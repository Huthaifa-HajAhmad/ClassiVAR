import type { ClassMinPoints } from './engine';
import type { HelperTables } from './helperTypes';

export type * from './helperTypes';

export interface RuleMeta {
  id: string;
  name: string;
  version: string;
  status: string;
  statusLabel: string;
  note: string | null;
  isCustom: boolean;
}

export interface RuleSource {
  id: string;
  citation: string;
  doi: string | null;
  url: string | null;
}

export interface GuideDetail {
  id: string;
  label: string;
  situation: string;
  strength: string | null;
}

export interface GeneLevelDetail {
  id: string;
  label: string;
  situation: string;
  steps: number | null;
}

export interface CriterionDetail {
  code: string;
  direction: string;
  title: string;
  description: string;
  strengths: string[];
  points: Record<string, number>;
  defaultStrength: string;
  maxStrength: string | null;
  originalStrength: string | null;
  source: string;
  strengthSource: string;
  discouraged: boolean;
  note: string | null;
  guideSource: string | null;
  geneLevelSource: string | null;
  guides: GuideDetail[];
  geneLevels: GeneLevelDetail[];
}

export interface RuleFact {
  id: string;
  question: string;
  answers: string[];
}

export interface RuleHint {
  fact: string;
  answer: string;
  text: string;
  source: string;
  note: string;
}

export interface ReviewStep {
  id: string;
  name: string;
  question: string;
  criteria: string[];
  helper: string | null;
  hints: RuleHint[];
}

export interface ExclusivePair {
  a: string;
  b: string;
  reason: string;
  source: string;
  currentOnly: boolean;
}

export interface RulesBundle {
  meta: RuleMeta;
  classMinPoints: ClassMinPoints;
  sources: RuleSource[];
  criteria: CriterionDetail[];
  facts: RuleFact[];
  path: ReviewStep[];
  exclusivePairs: ExclusivePair[];
  helpers: HelperTables;
}

export interface ReviewProgress {
  reviewed: number;
  deferred: number;
  total: number;
}

export interface StepPlan {
  id: string;
  index: number;
  name: string;
  question: string;
  criteria: string[];
  helper: string | null;
  progress: ReviewProgress;
  matchingHints: RuleHint[];
  deferredCodes: string[];
  unreviewedCodes: string[];
  appliedCodes: string[];
  observationCount: number;
}

export interface SuggestedStep {
  id: string;
  index: number;
  name: string;
  question: string;
  rankKind: 'hint' | 'deferred' | 'observation' | 'unreviewed';
  reason: string;
  missingCodes: string[];
  knownFindings: string[];
}

export interface ReviewPlan {
  status: string;
  ruleSetId: string;
  ruleSetVersion: string;
  ruleMismatch: boolean;
  ruleMismatchMessage: string | null;
  totalProgress: ReviewProgress;
  setAside: string[];
  criteriaStates: Record<string, string>;
  steps: StepPlan[];
  suggestedOrder: SuggestedStep[];
  nextStep: SuggestedStep | null;
  rivals: Record<string, string[]>;
  ba1Exception: boolean;
}

export interface GuideStrengthResult {
  strength: string | null;
  reason: string | null;
}
