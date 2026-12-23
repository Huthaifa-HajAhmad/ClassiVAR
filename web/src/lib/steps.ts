import type { StepId } from './types';

export interface StepDef {
  id: StepId;
  number: number;
  name: string;
  question: string;
  journeyHint: string;
}

export const STEPS: readonly [StepDef, ...StepDef[]] = [
  {
    id: 'variant',
    number: 1,
    name: 'Variant',
    question: 'Which variant are you reviewing?',
    journeyHint: 'Verify against Allele Registry & prefetch linked sources',
  },
  {
    id: 'condition',
    number: 2,
    name: 'Condition & gene',
    question: 'Which condition, and does the gene cause it?',
    journeyHint: 'Review prefetched ClinGen, G2P, PanelApp & CSPEC curations',
  },
  {
    id: 'evidence',
    number: 3,
    name: 'Evidence',
    question: 'What is known about this variant?',
    journeyHint: 'Inspect gnomAD v4.1, ProtVar, VEP & structured ClinVar reports',
  },
  {
    id: 'criteria',
    number: 4,
    name: 'Criteria',
    question: 'Which ACMG/AMP criteria apply?',
    journeyHint: 'Suggested, Guided, or All criteria — switch anytime',
  },
  {
    id: 'result',
    number: 5,
    name: 'Result',
    question: 'How does the evidence add up?',
    journeyHint: 'The class, points, reasons, simulations & comparison',
  },
];

export interface CaseStepFacts {
  variant: string;
  variantChecked: boolean;
  conditionName: string | null;
  gene: string;
  geneLinkDecided: boolean;
  observations: number;
  reports: number;
  reviewed: number;
  deferred: number;
  totalCriteria: number;
  counted: number;
  classSummary: string;
}

export function stepById(id: StepId): StepDef {
  return STEPS.find((s) => s.id === id) ?? STEPS[0];
}

export function nextStep(id: StepId): StepDef | null {
  const idx = STEPS.findIndex((s) => s.id === id);
  return (idx >= 0 ? STEPS[idx + 1] : undefined) ?? null;
}

export function previousStep(id: StepId): StepDef | null {
  const idx = STEPS.findIndex((s) => s.id === id);
  return (idx > 0 ? STEPS[idx - 1] : undefined) ?? null;
}

export function stepKicker(id: StepId): string {
  const s = stepById(id);
  return `Step ${s.number} of ${STEPS.length} · ${s.name}`;
}

export function isStepDone(id: StepId, facts: CaseStepFacts): boolean {
  switch (id) {
    case 'variant':
      return facts.variantChecked;
    case 'condition':
      return Boolean(facts.conditionName) && facts.geneLinkDecided;
    case 'evidence':
      return facts.observations > 0;
    case 'criteria':
      return facts.totalCriteria > 0 && facts.reviewed === facts.totalCriteria && facts.deferred === 0;
    case 'result':
      return false;
  }
}

function plural(count: number, word: string): string | null {
  if (count === 0) return null;
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function stepSummary(id: StepId, facts: CaseStepFacts): string {
  switch (id) {
    case 'variant':
      if (!facts.variant.trim()) return 'Not entered';
      return facts.variantChecked ? facts.variant : 'Not checked yet';
    case 'condition':
      if (!facts.conditionName) return 'Not chosen';
      if (!facts.gene.trim()) return facts.conditionName;
      return facts.geneLinkDecided
        ? `${facts.conditionName} · ${facts.gene}`
        : `${facts.conditionName} · ${facts.gene} link undecided`;
    case 'evidence': {
      const parts = [plural(facts.observations, 'observation'), plural(facts.reports, 'lab report')].filter(
        Boolean,
      ) as string[];
      return parts.length > 0 ? parts.join(' · ') : 'Nothing kept yet';
    }
    case 'criteria':
      if (facts.deferred > 0) {
        return `${facts.reviewed} of ${facts.totalCriteria} reviewed, ${facts.deferred} deferred · ${facts.counted} counted`;
      }
      return `${facts.reviewed} of ${facts.totalCriteria} reviewed · ${facts.counted} counted`;
    case 'result':
      return facts.classSummary;
  }
}
