import type { Applied, CaseFile, Criterion } from './types';
import type { CriterionDetail, ReviewProgress } from '../reviewTypes';

export function setFactAnswer(file: CaseFile, factId: string, answer: string | null): CaseFile {
  const facts = { ...(file.review?.facts ?? {}) };
  if (answer === null) {
    delete facts[factId];
  } else {
    facts[factId] = answer;
  }
  const review = {
    decisions: { ...(file.review?.decisions ?? {}) },
    ...(file.review?.observations?.length ? { observations: file.review.observations } : {}),
    facts,
  };
  return { ...file, review };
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
  const review = {
    decisions,
    ...(file.review?.observations?.length ? { observations: file.review.observations } : {}),
    facts: { ...(file.review?.facts ?? {}) },
  };
  return { ...file, today, review };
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

export function formatProgressWords(progress: ReviewProgress): string {
  if (progress.total === 0) return 'Reference only';
  if (progress.deferred === 0) return `${progress.reviewed} of ${progress.total} reviewed`;
  return `${progress.reviewed} of ${progress.total} reviewed, ${progress.deferred} deferred`;
}

export function reviewStateLabel(state: string): string {
  switch (state) {
    case 'applied':
      return 'Applied';
    case 'does_not_apply':
      return 'Does not apply';
    case 'deferred':
      return 'Deferred';
    case 'reference_only':
      return 'Reference only';
    default:
      return 'Not yet reviewed';
  }
}

export function detailToCriterion(detail: CriterionDetail): Criterion {
  return {
    code: detail.code,
    title: detail.title,
    description: detail.description,
    strengths: detail.strengths,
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
