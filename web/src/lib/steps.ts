import { classKeyFromLabel } from './format';
import type { Assessment, CaseFile, StepId } from './types';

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
    journeyHint: 'Enter the variant and confirm which one it is',
  },
  {
    id: 'condition',
    number: 2,
    name: 'Condition & gene',
    question: 'Which condition, and does the gene cause it?',
    journeyHint: 'Name the condition and say whether the gene causes it',
  },
  {
    id: 'evidence',
    number: 3,
    name: 'Evidence',
    question: 'What is known about this variant?',
    journeyHint: 'Read what public sources and laboratories report',
  },
  {
    id: 'criteria',
    number: 4,
    name: 'Criteria',
    question: 'Which ACMG/AMP criteria apply?',
    journeyHint: 'Choose the ACMG/AMP criteria that apply',
  },
  {
    id: 'result',
    number: 5,
    name: 'Result',
    question: 'How does the evidence add up?',
    journeyHint: 'See the class, the points and the reasons',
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

export const GENE_HELD_NOTE = 'Held at VUS: gene link doubtful';

/** The points reach a pathogenic class, but the doubtful gene link keeps the class shown at VUS. */
export function heldForGeneLink(caseFile: Pick<CaseFile, 'gene_decision'>, assessment: Assessment): boolean {
  return (
    caseFile.gene_decision === 'not_established' &&
    classKeyFromLabel(assessment.classification) === 'vus' &&
    assessment.points >= assessment.classMinPoints.likelyPathogenic
  );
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

function variantSummary(facts: CaseStepFacts): string {
  if (!facts.variant.trim()) return 'Not entered';
  return facts.variantChecked ? facts.variant : 'Not checked yet';
}

function conditionSummary({ conditionName, gene, geneLinkDecided }: CaseStepFacts): string {
  if (!conditionName) return 'Not chosen';
  if (!gene.trim()) return conditionName;
  return `${conditionName} · ${gene}${geneLinkDecided ? '' : ' link undecided'}`;
}

function evidenceSummary(facts: CaseStepFacts): string {
  const parts = [plural(facts.observations, 'observation'), plural(facts.reports, 'lab report')];
  return parts.filter(Boolean).join(' · ') || 'Nothing kept yet';
}

function criteriaSummary({ reviewed, totalCriteria, deferred, counted }: CaseStepFacts): string {
  const setAside = deferred > 0 ? `, ${deferred} deferred` : '';
  return `${reviewed} of ${totalCriteria} reviewed${setAside} · ${counted} counted`;
}

export function stepSummary(id: StepId, facts: CaseStepFacts): string {
  switch (id) {
    case 'variant':
      return variantSummary(facts);
    case 'condition':
      return conditionSummary(facts);
    case 'evidence':
      return evidenceSummary(facts);
    case 'criteria':
      return criteriaSummary(facts);
    case 'result':
      return facts.classSummary;
  }
}
