import type { Inheritance } from './engine';

export interface Cutoff {
  strength: string;
  at: number;
}

export interface PopulationTable {
  ba1Source: string;
  ba1Frequency: number;
  ba1MinAlleles: number;
  bs1Source: string;
  pm2Source: string;
  notes: string[];
}

export interface PredictorTable {
  id: string;
  name: string;
  source: string;
  reference: string;
  note: string | null;
  calibrated: string | null;
  minScore: number | null;
  maxScore: number | null;
  eligibility: string | null;
  pathogenic: Cutoff[];
  benign: Cutoff[];
}

export interface FunctionalTable {
  source: string;
  controlsModerateMin: number;
  pathogenic: Cutoff[];
  benign: Cutoff[];
}

export interface YieldStep {
  at: number;
  points: number;
}

export interface SegregationKind {
  id: string;
  label: string;
  pointsEach: number;
  note: string | null;
}

export interface LocusTable {
  source: string;
  capPoints: number;
  yieldTextMinimum: number;
  homogeneityText: string;
  notes: string[];
  pp4Yield: YieldStep[];
  segregation: SegregationKind[];
}

export interface NonSegregationSituation {
  id: string;
  label: string;
  applies: boolean;
  text: string;
}

export interface NonSegregationTable {
  source: string;
  strength: string;
  situations: NonSegregationSituation[];
}

export interface DeNovoPhenotype {
  id: string;
  label: string;
  confirmed: number;
  unconfirmed: number;
  maxPoints: number | null;
}

export interface DeNovoTable {
  source: string;
  recessiveText: string;
  notes: string[];
  thresholds: Cutoff[];
  phenotypes: DeNovoPhenotype[];
}

export interface Pm3Row {
  id: string;
  label: string;
  points: number;
  maxPoints: number | null;
}

export interface Pm3Table {
  source: string;
  notes: string[];
  rows: Pm3Row[];
  thresholds: Cutoff[];
}

export interface HelperTables {
  population: PopulationTable | null;
  predictors: PredictorTable[];
  functional: FunctionalTable | null;
  locusEvidence: LocusTable | null;
  nonSegregation: NonSegregationTable | null;
  deNovo: DeNovoTable | null;
  pm3: Pm3Table | null;
}

export interface EvidenceReading {
  code: string;
  published: string;
  strength: string;
}

export interface PopulationInput {
  frequency: number | null;
  alleles: number | null;
  filtering_frequency: number | null;
  absent: boolean;
  inheritance: Inheritance | null;
  architecture: {
    prevalence: number;
    penetrance: number;
    allelic_contribution: number;
    genetic_contribution: number;
  } | null;
  gene_ba1: number | null;
  gene_bs1: number | null;
  gene_pm2: number | null;
}

export interface PopulationFinding {
  code: string;
  reading: EvidenceReading | null;
  why: string;
}

export interface PopulationResult {
  maxCredibleFrequency: number | null;
  findings: PopulationFinding[];
}

export interface LocusInput {
  diagnostic_yield: number | null;
  variants_on_allele: number;
  segregation_counts: { kind_id: string; count: number }[];
  pp1_allowed: boolean;
}

export interface LocusChoice {
  pp1: EvidenceReading | null;
  pp4: EvidenceReading | null;
}

export interface LocusReading {
  pp1Points: number;
  pp4Points: number;
  sum: number;
  total: number;
  capped: boolean;
  belowTextMinimum: boolean;
  choices: LocusChoice[];
}

export interface NonSegregationReading {
  situationId: string;
  applies: boolean;
  text: string;
  reading: EvidenceReading | null;
}

export interface DeNovoInput {
  counts: [number, number][];
  recessive_without_second_variant: boolean;
}

export interface DeNovoReading {
  points: number;
  evidence: EvidenceReading | null;
  pm6: EvidenceReading | null;
  loweredForRecessive: boolean;
}

export interface Pm3Reading {
  points: number;
  evidence: EvidenceReading | null;
}
