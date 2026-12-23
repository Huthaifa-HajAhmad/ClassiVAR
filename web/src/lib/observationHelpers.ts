import type { CaseFile } from './types';

export function normalizeObservationText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function formatLookupObservationFinding(
  itemTitle: string,
  itemDetail: string,
  sourceName: string,
  mismatchQuery?: string,
): string {
  const cleanTitle = itemTitle.trim();
  const cleanDetail = itemDetail.trim();
  const base =
    cleanTitle.toLowerCase() === sourceName.trim().toLowerCase()
      ? cleanDetail
      : `${cleanTitle}: ${cleanDetail}`;
  const q = mismatchQuery?.trim();
  return q ? `[Query ${q}] ${base}` : base;
}

export function isObservationAlreadyKept(file: CaseFile, findingText: string): boolean {
  const target = normalizeObservationText(findingText);
  return (file.review?.observations ?? []).some(
    (obs) => normalizeObservationText(obs.finding) === target,
  );
}
