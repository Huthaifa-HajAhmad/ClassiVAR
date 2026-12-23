export type {
  Applied,
  Assessment,
  AssessmentItem,
  CaseFile,
  CaseReview,
  ClassKey,
  ClassMinPoints,
  Condition,
  Criterion,
  CriterionGeneLevel,
  CriterionGuide,
  GeneDecision,
  Inheritance,
  Observation,
  Origin,
  RecordSource,
  ReviewDecision,
  RuleSetRef,
  SavedRecord,
  VariantIdentity,
} from '../engine';

export type StepId = 'variant' | 'condition' | 'evidence' | 'criteria' | 'result';
export type CriteriaViewMode = 'suggested' | 'guided' | 'all';
export type PictureMode = 'dial' | 'column' | 'track';
export type ThemeMode = 'light' | 'dark';
export type GenomeBuild = 'GRCh37' | 'GRCh38';

export type LookupEndpoint =
  | 'registry'
  | 'clinvar'
  | 'clingen'
  | 'g2p'
  | 'panelapp-uk'
  | 'panelapp-au'
  | 'cspec'
  | 'gnomad'
  | 'protvar'
  | 'myvariant'
  | 'vep';

export interface LookupRequest {
  query: string;
  build?: GenomeBuild;
}

export interface ClinVarSubmissionItem {
  accession: string;
  submitter: string;
  last_evaluated: string | null;
  classification: string;
  class: import('../engine').ClassKey | null;
  review_status: string;
  condition: import('../engine').Condition | null;
  stated_criteria: string | null;
  narrative: string;
  pubmed_ids: string[];
  variation_accession?: string | null;
  variation_name?: string | null;
  source_url?: string | null;
}

export interface LookupItem {
  title: string;
  detail: string;
  disease_id?: string;
  identity?: import('../engine').VariantIdentity;
  pmids?: number[];
  submission?: ClinVarSubmissionItem;
}

export type LookupResponse =
  | { ok: true; source: string; fetched_on: string; data: LookupItem[] }
  | { ok: false; message: string };

export interface CachedLookupEntry {
  endpoint: LookupEndpoint;
  query: string;
  build?: GenomeBuild;
  response: Extract<LookupResponse, { ok: true }>;
  retrievedAtMs: number;
}

export interface LookupOptions {
  bypassCache?: boolean;
  nowMs?: number;
}

export interface OutboundQueryDisclosure {
  endpoint: LookupEndpoint;
  provider: string;
  valueType: string;
  value: string;
  build?: GenomeBuild;
  summary: string;
}
