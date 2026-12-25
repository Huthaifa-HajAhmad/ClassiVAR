export type {
  Applied,
  Assessment,
  AssessmentItem,
  CaseFile,
  ClassKey,
  ClassMinPoints,
  Condition,
  Criterion,
  GeneDecision,
  GenomeBuild,
  Inheritance,
  Observation,
  Origin,
  ReviewDecision,
  SavedRecord,
  Strength,
  VariantIdentity,
} from '../engine';

export type { LookupItem, Submission } from '../generated/lookup';

import type { GenomeBuild } from '../engine';
import type { LookupFailed, LookupFound } from '../generated/lookup';

export type StepId = 'variant' | 'condition' | 'evidence' | 'criteria' | 'result';
export type CriteriaViewMode = 'suggested' | 'guided' | 'all';
export type PictureMode = 'dial' | 'column' | 'track';
export type ThemeMode = 'light' | 'dark';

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
  | 'vep';

export interface LookupRequest {
  query: string;
  build?: GenomeBuild;
}

export type LookupResponse = LookupFound | LookupFailed;

export interface CachedLookupEntry {
  endpoint: LookupEndpoint;
  query: string;
  build?: GenomeBuild;
  response: LookupFound;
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
