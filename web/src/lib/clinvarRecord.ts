import { MAX_SOURCE_CHARS, MAX_NARRATIVE_CHARS, MAX_PUBMED_IDS, MIN_YEAR, MAX_YEAR } from '../generated/engine';
import { isMondoId, MAX_CONDITION_CHARS, MAX_LAB_CHARS, todayUtcDate } from './caseHelpers';
import { isValidPubmedId } from './clinvarFilters';
import type { Submission, Condition, SavedRecord } from './types';

function daysInMonth(year: number, month: number): number {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  if (month === 2) return leap ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidCalendarDate(text: string | null | undefined): text is string {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(5, 7));
  const day = Number(text.slice(8, 10));
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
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

function wholeCodesWithinLimit(list: string): string {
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

function submitterName(submission: Submission): string {
  return submission.submitter.trim() || 'Unnamed submitter';
}

export function recordFromSubmission(submission: Submission, today: string): SavedRecord {
  const evaluated = isValidCalendarDate(submission.last_evaluated) ? submission.last_evaluated : null;
  const stated = submission.stated_criteria?.trim();
  const narrative = submission.narrative
    ? truncateWithEllipsis(submission.narrative.trim(), MAX_NARRATIVE_CHARS)
    : '';
  return {
    label: truncateWithEllipsis(submitterName(submission), MAX_LAB_CHARS),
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

function trimmedOrNull(text: string | null | undefined): string | null {
  return text?.trim() || null;
}

function isConditionLimited(original: Condition | null, kept: SavedRecord['condition']): boolean {
  const mondo = trimmedOrNull(original?.mondo)?.toUpperCase();
  return kept?.name !== (original?.name.trim() || undefined) || kept?.mondo !== mondo;
}

function isSourceLimited(original: Submission, kept: SavedRecord['source']): boolean {
  if (!kept) return true;
  return (
    kept.accession !== original.accession.trim() ||
    kept.review_status !== original.review_status.trim() ||
    kept.last_evaluated !== trimmedOrNull(original.last_evaluated) ||
    kept.narrative !== original.narrative.trim() ||
    kept.stated_criteria !== trimmedOrNull(original.stated_criteria) ||
    kept.pubmed_ids.length !== (original.pubmed_ids ?? []).length
  );
}

/** True when the case format could not hold everything the submission says. */
export function isRecordLimited(original: Submission, record: SavedRecord): boolean {
  return (
    record.label !== submitterName(original) ||
    isConditionLimited(original.condition, record.condition) ||
    isSourceLimited(original, record.source)
  );
}
