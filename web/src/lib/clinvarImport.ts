import { MAX_RECORDS, todayUtcDate } from './caseHelpers';
import { isRecordLimited, isValidCalendarDate, recordFromSubmission } from './clinvarRecord';
import type { Submission, SavedRecord } from './types';

export {
  type ClinVarClassFilter,
  type ClinVarConditionFilter,
  type ClinVarStatusFilter,
  clinvarAccessionUrl,
  clinvarSubmissionUrl,
  filterClinVarSubmissions,
  formatInheritanceLabel,
  pubmedUrl,
} from './clinvarFilters';


export interface ClinVarImportOptions {
  existingRecords: SavedRecord[];
  selectedAccessions?: ReadonlySet<string>;
  maxRecords?: number;
  today?: string;
}

export interface ClinVarImportPlan {
  records: SavedRecord[];
  importedAccessions: string[];
  unclassified: number;
  alreadyThere: number;
  noRoom: number;
  summary: string;
}

function compareDateDesc(a: string | null, b: string | null): number {
  const aValid = isValidCalendarDate(a) ? a : null;
  const bValid = isValidCalendarDate(b) ? b : null;
  if (aValid && !bValid) return -1;
  if (!aValid && bValid) return 1;
  if (!aValid || !bValid) return 0;
  return bValid.localeCompare(aValid);
}

function compareRecordDateAsc(a: number | string | null, b: number | string | null): number {
  const aStr = a === null ? '' : String(a);
  const bStr = b === null ? '' : String(b);
  return aStr.localeCompare(bStr);
}

export function existingClinVarAccessions(records: SavedRecord[]): Set<string> {
  const set = new Set<string>();
  for (const rec of records) {
    const acc = rec.source?.accession?.trim();
    if (acc) set.add(acc);
  }
  return set;
}

/** The submissions that can become a new record, and how many cannot. */
function newClassifiedSubmissions(submissions: Submission[], { existingRecords, selectedAccessions }: ClinVarImportOptions) {
  const considered = selectedAccessions
    ? submissions.filter((s) => selectedAccessions.has(s.accession))
    : submissions;
  const classified = considered.filter((s) => s.class !== null);
  const seen = existingClinVarAccessions(existingRecords);
  const fresh = classified.filter(({ accession }) => {
    const key = accession.trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    fresh,
    unclassified: considered.length - classified.length,
    alreadyThere: classified.length - fresh.length,
  };
}

export function planClinVarImport(
  submissions: Submission[],
  options: ClinVarImportOptions,
): ClinVarImportPlan {
  const maxRecords = options.maxRecords ?? MAX_RECORDS;
  const today = options.today ?? todayUtcDate();
  const room = Math.max(0, maxRecords - options.existingRecords.length);

  const { fresh, unclassified, alreadyThere } = newClassifiedSubmissions(submissions, options);
  const sortedNewest = [...fresh].sort((a, b) => compareDateDesc(a.last_evaluated, b.last_evaluated));
  const noRoom = Math.max(0, sortedNewest.length - room);
  const kept = sortedNewest.slice(0, room);

  const records = kept.map(sub => recordFromSubmission(sub, today));
  const limited = records.some((record, index) => {
    const original = kept[index];
    return original !== undefined && isRecordLimited(original, record);
  });
  records.sort((a, b) => compareRecordDateAsc(a.year, b.year));

  const variationAccession = submissions.find((s) => s.variation_accession)?.variation_accession;
  const summary = buildImportSummary(
    { imported: records.length, alreadyThere, unclassified, noRoom, maxRecords },
    variationAccession ?? undefined,
  );

  return {
    records,
    importedAccessions: records.map((r) => r.source?.accession ?? '').filter(Boolean),
    unclassified,
    alreadyThere,
    noRoom,
    summary: limited
      ? summary + ' Some fields were shortened or omitted to fit the case format. Check the original submission.'
      : summary,
  };
}

function buildImportSummary(
  counts: { imported: number; alreadyThere: number; unclassified: number; noRoom: number; maxRecords: number },
  variationAccession?: string,
): string {
  const target = variationAccession ? `ClinVar ${variationAccession}` : 'ClinVar';
  const parts = [
    `Imported ${counts.imported} record${counts.imported === 1 ? '' : 's'} from ${target}.`,
  ];
  if (counts.alreadyThere > 0) parts.push(`${counts.alreadyThere} already in the case or repeated in this selection.`);
  if (counts.unclassified > 0) {
    parts.push(
      `${counts.unclassified} had no class from the five (for example "not provided" or "risk factor") and were skipped.`,
    );
  }
  if (counts.noRoom > 0) {
    parts.push(
      `${counts.noRoom} older submission${counts.noRoom === 1 ? '' : 's'} did not fit (limit ${counts.maxRecords} records per case).`,
    );
  }
  parts.push('Lab-stated codes were kept as reference text only. None were counted.');
  return parts.join(' ');
}
