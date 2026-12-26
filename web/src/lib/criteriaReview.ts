import { withReview } from './reviewAnswers';
import type { Applied, CaseFile, Criterion } from './types';
import type { CriterionDetail, ReviewProgress } from '../reviewTypes';

export function setFactAnswer(file: CaseFile, factId: string, answer: string | null): CaseFile {
  const facts = { ...(file.review?.facts ?? {}) };
  if (answer === null) {
    delete facts[factId];
  } else {
    facts[factId] = answer;
  }
  return withReview(file, { facts });
}

export function replaceWithReading(
  file: CaseFile,
  rivals: readonly string[],
  applied: Applied,
): CaseFile {
  const rivalSet = new Set(rivals);
  const today = [
    ...file.today.filter((item) => item.code !== applied.code && !rivalSet.has(item.code)),
    applied,
  ];
  const decisions = { ...(file.review?.decisions ?? {}) };
  delete decisions[applied.code];
  for (const rival of rivalSet) {
    delete decisions[rival];
  }
  return withReview({ ...file, today }, { decisions });
}

export function dropSettledKeeps(
  kept: ReadonlySet<string>,
  rivalsMap: Record<string, string[]>,
): Set<string> {
  const next = new Set<string>();
  for (const code of kept) {
    if ((rivalsMap[code]?.length ?? 0) > 0) {
      next.add(code);
    }
  }
  return next;
}

export function joinCodes(codes: readonly string[]): string {
  if (codes.length === 0) return '';
  if (codes.length === 1) return codes[0] ?? '';
  if (codes.length === 2) return `${codes[0]} and ${codes[1]}`;
  return `${codes.slice(0, -1).join(', ')} and ${codes[codes.length - 1]}`;
}

function referenceWords(count: number): string {
  if (count === 0) return '';
  return `; ${count} more ${count === 1 ? 'is' : 'are'} for reference only`;
}

/** `referenceCount` is the criteria that are listed but are not part of the review. */
export function formatProgressWords(progress: ReviewProgress, referenceCount = 0): string {
  if (progress.total === 0) return 'Reference only';
  const deferred = progress.deferred === 0 ? '' : `, ${progress.deferred} deferred`;
  return `${progress.reviewed} of ${progress.total} reviewed${deferred}${referenceWords(referenceCount)}`;
}

/** `points` are the engine's points for each strength; benign ones are negative. */
export function isAboveDefault(
  points: Partial<Record<string, number>> | undefined,
  strength: string,
  defaultStrength: string,
): boolean {
  return Math.abs(points?.[strength] ?? 0) > Math.abs(points?.[defaultStrength] ?? 0);
}

export function detailToCriterion(detail: CriterionDetail): Criterion {
  return {
    code: detail.code,
    title: detail.title,
    description: detail.description,
    strengths: detail.strengths,
    recordedStrengths: detail.recordedStrengths,
    defaultStrength: detail.defaultStrength,
    discouraged: detail.discouraged,
    guides: detail.guides
      .filter((g): g is typeof g & { strength: string } => Boolean(g.strength))
      .map((g) => ({ id: g.id, label: g.label, strength: g.strength })),
    geneLevels: detail.geneLevels
      .filter((g) => g.steps !== null)
      .map((g) => ({ id: g.id, label: g.label })),
  };
}

export function safeSourceUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('http://') ? trimmed : null;
}
