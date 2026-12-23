import {
  isMondoId,
  MAX_CONDITION_CHARS,
  MAX_LAB_CHARS,
  MAX_RECORDS,
  todayUtcDate,
} from './caseHelpers';
import { isValidPubmedId } from './clinvarFilters';
import type { ClinVarSubmissionItem, Condition, SavedRecord } from './types';

export {
  type ClinVarClassFilter,
  type ClinVarConditionFilter,
  type ClinVarFilterOptions,
  type ClinVarStatusFilter,
  clinvarAccessionUrl,
  clinvarSubmissionUrl,
  filterClinVarSubmissions,
  formatInheritanceLabel,
  isValidPubmedId,
  MAX_PUBMED_ID_CHARS,
  pubmedUrl,
} from './clinvarFilters';

export const MAX_SOURCE_CHARS = 300;
export const MAX_NARRATIVE_CHARS = 2000;
export const MAX_PUBMED_IDS = 20;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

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

export function isValidCalendarDate(text: string | null | undefined): text is string {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(5, 7));
  const day = Number(text.slice(8, 10));
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth =
    month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return day >= 1 && day <= daysInMonth;
}

function takeChars(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max).join('');
}

function truncateWithEllipsis(text: string, max: number): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  return `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

export function wholeCodesWithinLimit(list: string): string {
  if (Array.from(list).length <= MAX_SOURCE_CHARS) return list;
  const room = MAX_SOURCE_CHARS - Array.from(', …').length;
  let kept = '';
  for (const code of list.split(', ')) {
    const candidate = kept ? `${kept}, ${code}` : code;
    if (Array.from(candidate).length > room) break;
    kept = candidate;
  }
  return kept ? `${kept}, …` : '…';
}

function sanitizePubmedIds(ids: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = raw.trim();
    if (!isValidPubmedId(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_PUBMED_IDS) break;
  }
  return out;
}

function sanitizeCondition(condition: Condition | null): Condition | null {
  if (!condition) return null;
  const name = takeChars(condition.name.trim(), MAX_CONDITION_CHARS);
  if (!name) return null;
  const mondo = condition.mondo?.trim();
  return {
    name,
    ...(mondo && isMondoId(mondo) ? { mondo: mondo.toUpperCase() } : {}),
    inheritance: condition.inheritance ?? 'unknown',
  };
}

function recordFromSubmission(submission: ClinVarSubmissionItem, today: string): SavedRecord {
  const evaluated = isValidCalendarDate(submission.last_evaluated) ? submission.last_evaluated : null;
  const stated = submission.stated_criteria?.trim();
  const narrative = submission.narrative
    ? truncateWithEllipsis(submission.narrative.trim(), MAX_NARRATIVE_CHARS)
    : '';
  return {
    label: truncateWithEllipsis(submission.submitter.trim() || 'Unnamed submitter', MAX_LAB_CHARS),
    year: evaluated,
    class: submission.class,
    condition: sanitizeCondition(submission.condition),
    source: {
      accession: takeChars(submission.accession.trim(), MAX_SOURCE_CHARS),
      review_status: takeChars(submission.review_status.trim(), MAX_SOURCE_CHARS),
      last_evaluated: evaluated,
      stated_criteria: stated ? wholeCodesWithinLimit(stated) : null,
      narrative,
      pubmed_ids: sanitizePubmedIds(submission.pubmed_ids ?? []),
      imported_on: isValidCalendarDate(today) ? today : todayUtcDate(),
    },
    criteria: [],
  };
}

function isRecordLimited(original: ClinVarSubmissionItem, record: SavedRecord): boolean {
  const origDate = original.last_evaluated?.trim() || null;
  const origMondo = original.condition?.mondo?.trim() || undefined;
  return (
    record.label !== (original.submitter.trim() || 'Unnamed submitter') ||
    record.condition?.name !== (original.condition?.name.trim() || undefined) ||
    record.condition?.mondo !== (origMondo && isMondoId(origMondo) ? origMondo.toUpperCase() : undefined) ||
    (origMondo !== undefined && !isMondoId(origMondo)) ||
    record.source?.accession !== original.accession.trim() ||
    record.source?.review_status !== original.review_status.trim() ||
    record.source?.last_evaluated !== origDate ||
    record.source?.narrative !== original.narrative.trim() ||
    record.source?.stated_criteria !== (original.stated_criteria?.trim() || null) ||
    record.source?.pubmed_ids.length !== (original.pubmed_ids ?? []).length
  );
}

function compareDateDesc(a: string | null, b: string | null): number {
  const aValid = isValidCalendarDate(a) ? a : null;
  const bValid = isValidCalendarDate(b) ? b : null;
  if (aValid && !bValid) return -1;
  if (!aValid && bValid) return 1;
  if (!aValid && !bValid) return 0;
  return bValid!.localeCompare(aValid!);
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

export function planClinVarImport(
  submissions: ClinVarSubmissionItem[],
  options: ClinVarImportOptions,
): ClinVarImportPlan {
  const maxRecords = options.maxRecords ?? MAX_RECORDS;
  const today = options.today ?? todayUtcDate();
  const existing = existingClinVarAccessions(options.existingRecords);
  const room = Math.max(0, maxRecords - options.existingRecords.length);

  const considered = options.selectedAccessions
    ? submissions.filter((s) => options.selectedAccessions!.has(s.accession))
    : submissions;

  const classified = considered.filter((s) => s.class !== null);
  const unclassified = considered.length - classified.length;

  const fresh = classified.filter(({ accession }) => {
    const key = accession.trim();
    if (existing.has(key)) return false;
    existing.add(key);
    return true;
  });
  const alreadyThere = classified.length - fresh.length;

  const sortedNewest = [...fresh].sort((a, b) => compareDateDesc(a.last_evaluated, b.last_evaluated));
  const noRoom = Math.max(0, sortedNewest.length - room);
  const kept = sortedNewest.slice(0, room);

  const records = kept.map(sub => recordFromSubmission(sub, today));
  const limited = records.some((record, index) => isRecordLimited(kept[index], record));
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
