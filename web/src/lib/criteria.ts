import type { Applied, CaseFile, Criterion, ReviewDecision } from './types';
export {
  detailToCriterion,
  dropSettledKeeps,
  formatProgressWords,
  joinCodes,
  replaceWithReading,
  reviewStateLabel,
  safeSourceUrl,
  setFactAnswer,
} from './criteriaReview';

export interface GuidedGroup {
  id: string;
  label: string;
  question: string;
  codes: readonly string[];
}

export const GUIDED_GROUPS: readonly GuidedGroup[] = [
  {
    id: 'population',
    label: 'Population',
    question: 'How common is the variant in population data?',
    codes: ['BA1', 'BS1', 'PM2'],
  },
  {
    id: 'variant-type',
    label: 'Variant type',
    question: 'What kind of change is it, and where?',
    codes: ['PVS1', 'PS1', 'PM1', 'PM4', 'PM5', 'PP2', 'BP1', 'BP3', 'BP7'],
  },
  {
    id: 'predictors',
    label: 'Computational',
    question: 'What do the predictors say?',
    codes: ['PP3', 'BP4'],
  },
  {
    id: 'functional',
    label: 'Functional',
    question: 'What do functional studies show?',
    codes: ['PS3', 'BS3'],
  },
  {
    id: 'case-data',
    label: 'Case data',
    question: 'Who carries the variant, and how specific is the clinical presentation?',
    codes: ['PS4', 'PP4', 'BS2'],
  },
  {
    id: 'segregation',
    label: 'Segregation',
    question: 'Does it track with disease in families?',
    codes: ['PP1', 'BS4'],
  },
  {
    id: 'de-novo',
    label: 'De novo',
    question: 'Did it arise de novo?',
    codes: ['PS2', 'PM6'],
  },
  {
    id: 'other-allele',
    label: 'Allelic',
    question: 'Are the variants on the same or opposite copies of the gene?',
    codes: ['PM3', 'BP2'],
  },
  {
    id: 'other-cause',
    label: 'Other cause',
    question: 'Is there another cause for the disease?',
    codes: ['BP5'],
  },
  {
    id: 'other-sources',
    label: 'Other reports',
    question: 'What do other sources report? Reference only.',
    codes: ['PP5', 'BP6'],
  },
];

export const MAX_REASON_CHARS = 500;
export const DISCOURAGED_CODES = new Set(['PP5', 'BP6']);

const STRENGTH_LABELS: Record<string, string> = {
  supporting: 'Supporting',
  moderate: 'Moderate',
  strong: 'Strong',
  very_strong: 'Very strong',
  stand_alone: 'Stand-alone',
};

const STRENGTH_POINTS: Record<string, number> = {
  supporting: 1,
  moderate: 2,
  strong: 4,
  very_strong: 8,
  stand_alone: 8,
};

export function criterionDirection(code: string): 'pathogenic' | 'benign' {
  return /^B/i.test(code.trim()) ? 'benign' : 'pathogenic';
}

export function formatStrength(strength: string): string {
  const key = strength.trim().toLowerCase().replace(/\s+/g, '_');
  return STRENGTH_LABELS[key] ?? strength;
}

export function strengthPoints(code: string, strength: string): number {
  const key = strength.trim().toLowerCase().replace(/\s+/g, '_');
  const mag = STRENGTH_POINTS[key] ?? 0;
  return criterionDirection(code) === 'benign' ? -mag : mag;
}

export function isGuidedCriterion(criterion: Criterion): boolean {
  return criterion.guides.length > 0 || criterion.geneLevels.length > 0;
}

export function groupCriteria(all: Criterion[]): { group: GuidedGroup; items: Criterion[] }[] {
  const byCode = new Map(all.map((c) => [c.code, c]));
  const placed = new Set<string>();
  const result = GUIDED_GROUPS.map((group) => {
    const items = group.codes
      .map((code) => byCode.get(code))
      .filter((c): c is Criterion => Boolean(c));
    items.forEach((c) => placed.add(c.code));
    return { group, items };
  }).filter((entry) => entry.items.length > 0);

  const extras = all.filter((c) => !placed.has(c.code));
  if (extras.length > 0) {
    result.push({
      group: {
        id: 'additional',
        label: 'Additional',
        question: 'Additional criteria from the loaded rules',
        codes: extras.map((c) => c.code),
      },
      items: extras,
    });
  }
  return result;
}

export function buildApplied(
  criterion: Criterion,
  input: { strength: string; situation?: string; geneLevel?: string; reason?: string },
): Applied {
  const reason = input.reason?.trim() ?? '';
  if (reason.length > MAX_REASON_CHARS) {
    throw new Error(`Reason for ${criterion.code} must be ${MAX_REASON_CHARS} characters or fewer.`);
  }
  if (criterion.geneLevels.length > 0 && !input.geneLevel) {
    throw new Error(`${criterion.code} requires a gene-level answer before it can be applied.`);
  }
  if (criterion.guides.length > 0 && !input.situation) {
    throw new Error(`${criterion.code} requires a guide situation answer before it can be applied.`);
  }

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
  const review = {
    decisions,
    ...(file.review?.observations?.length ? { observations: file.review.observations } : {}),
    facts: { ...(file.review?.facts ?? {}) },
  };
  return { ...file, today, review };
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
  const review = {
    decisions,
    ...(file.review?.observations?.length ? { observations: file.review.observations } : {}),
    facts: { ...(file.review?.facts ?? {}) },
  };
  return { ...file, today, review };
}

export function criterionReviewCounts(file: CaseFile, criteriaList: Criterion[]) {
  const active = criteriaList.filter((c) => !(c.discouraged ?? DISCOURAGED_CODES.has(c.code)));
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
