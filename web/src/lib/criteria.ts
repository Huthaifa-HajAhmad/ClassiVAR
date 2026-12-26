import { MAX_REASON_CHARS } from '../generated/engine';
import { withReview } from './reviewAnswers';
import type { Applied, Strength, CaseFile, Criterion, ReviewDecision } from './types';
export { MAX_REASON_CHARS };
export {
  detailToCriterion,
  dropSettledKeeps,
  formatProgressWords,
  isAboveDefault,
  joinCodes,
  replaceWithReading,
  safeSourceUrl,
  setFactAnswer,
} from './criteriaReview';


const STRENGTH_LABELS: Record<string, string> = {
  supporting: 'Supporting',
  moderate: 'Moderate',
  strong: 'Strong',
  very_strong: 'Very strong',
  stand_alone: 'Stand-alone',
};

export function criterionDirection(code: string): 'pathogenic' | 'benign' {
  return /^B/i.test(code.trim()) ? 'benign' : 'pathogenic';
}

export function formatStrength(strength: string): string {
  const key = strength.trim().toLowerCase().replace(/\s+/g, '_');
  return STRENGTH_LABELS[key] ?? strength;
}

export function isGuidedCriterion(criterion: Criterion): boolean {
  return criterion.guides.length > 0 || criterion.geneLevels.length > 0;
}

interface AppliedInput {
  strength: Strength;
  situation?: string;
  geneLevel?: string;
  reason?: string;
}

function requireAnswers(criterion: Criterion, input: AppliedInput, reason: string): void {
  if (reason.length > MAX_REASON_CHARS) {
    throw new Error(`Reason for ${criterion.code} must be ${MAX_REASON_CHARS} characters or fewer.`);
  }
  if (criterion.geneLevels.length > 0 && !input.geneLevel) {
    throw new Error(`${criterion.code} requires a gene-level answer before it can be applied.`);
  }
  if (criterion.guides.length > 0 && !input.situation) {
    throw new Error(`${criterion.code} requires a guide situation answer before it can be applied.`);
  }
}

export function buildApplied(criterion: Criterion, input: AppliedInput): Applied {
  const reason = input.reason?.trim() ?? '';
  requireAnswers(criterion, input, reason);

  const applied: Applied = { code: criterion.code, strength: input.strength };
  if (input.situation) applied.situation = input.situation;
  if (input.geneLevel) applied.gene_level = input.geneLevel;
  if (reason.length > 0) applied.reason = reason;
  return applied;
}

export function applyCriterionToCase(file: CaseFile, applied: Applied): CaseFile {
  const today = [...file.today.filter((item) => item.code !== applied.code), applied];
  const decisions = { ...(file.review?.decisions ?? {}) };
  delete decisions[applied.code];
  return withReview({ ...file, today }, { decisions });
}

export function removeCriterionFromCase(file: CaseFile, code: string): CaseFile {
  return { ...file, today: file.today.filter((item) => item.code !== code) };
}

export function setReviewDecision(
  file: CaseFile,
  code: string,
  decision: ReviewDecision | null,
): CaseFile {
  const decisions = { ...(file.review?.decisions ?? {}) };
  if (decision === null) {
    delete decisions[code];
  } else {
    decisions[code] = decision;
  }
  // A review decision never counts evidence: remove any applied item for the same code.
  const today = decision === null ? file.today : file.today.filter((item) => item.code !== code);
  return withReview({ ...file, today }, { decisions });
}

export function criterionReviewCounts(file: CaseFile, criteriaList: Criterion[]) {
  const active = criteriaList.filter((c) => !c.discouraged);
  const validCodes = new Set(active.map((c) => c.code));
  const applied = new Set(file.today.map((a) => a.code).filter((c) => validCodes.has(c)));
  const decisions = file.review?.decisions ?? {};
  let deferred = 0;
  let doesNotApply = 0;
  for (const [code, decision] of Object.entries(decisions)) {
    if (!validCodes.has(code) || applied.has(code)) continue;
    if (decision === 'deferred') deferred += 1;
    if (decision === 'does_not_apply') doesNotApply += 1;
  }
  const reviewed = applied.size + deferred + doesNotApply;
  return { reviewed, deferred, doesNotApply, appliedCount: applied.size, total: active.length };
}
