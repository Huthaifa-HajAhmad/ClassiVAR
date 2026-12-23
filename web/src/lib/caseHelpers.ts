import { isObservationAlreadyKept } from './observationHelpers';
import { buildOfAccession, recognizeVariantNotation } from './variantNotation';
export {
  formatLookupObservationFinding,
  isObservationAlreadyKept,
  normalizeObservationText,
} from './observationHelpers';
import type {
  CaseFile,
  Condition,
  GenomeBuild,
  LookupEndpoint,
  Observation,
  SavedRecord,
  VariantIdentity,
} from './types';

export {
  clearCheckedIdentity,
  clearVariantDependentState,
  describeVariantEvidence,
  hasVariantEvidenceConflict,
  isSameAlleleIdentity,
  needsIdentityClearConfirm,
  summarizeVariantEvidence,
  updateConditionWithDependencies,
} from './variantDependencies';
export type { VariantEvidenceSummary } from './variantDependencies';

export const MAX_VARIANT_CHARS = 300;
export const MAX_CONDITION_CHARS = 200;
export const MAX_OBSERVATION_CHARS = 2000;
export const MAX_LAB_CHARS = 60;
export const MAX_GENE_SYMBOL_CHARS = 20;
export const MAX_REVIEW_NAME_CHARS = 80;
export const MAX_REVIEW_ENTRIES = 300;
export const MAX_RECORDS = 30;
export const MAX_OBSERVATIONS = 100;

export function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isMondoId(value: string): boolean {
  return /^MONDO:\d{7}$/i.test(value.trim());
}

export function isValidGeneSymbol(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_GENE_SYMBOL_CHARS && /^[A-Za-z0-9-]+$/.test(trimmed);
}

export function isValidNcHgvs(value: string): boolean {
  return /^NC_\d+\.\d+:g\./.test(value.trim());
}

export function isSingleSubstitutionGrch38(value: string | null | undefined): boolean {
  const trimmed = value?.trim() ?? '';
  const match = trimmed.match(/^(NC_\d+\.\d+):g\.([1-9]\d*)([ACGT])>([ACGT])$/);
  return Boolean(match && match[3] !== match[4] && buildOfAccession(match[1]) === 'GRCh38');
}

export function isBareCoordinate(value: string): boolean {
  return /^(?:chr)?(?:[1-9]|1\d|2[0-2]|X|Y|M|MT)[:\-\s]\d+/i.test(value.trim());
}

export function validateLookupQuery(
  endpoint: LookupEndpoint,
  query: string,
  build?: GenomeBuild,
): string | null {
  const trimmed = query.trim();
  if (!trimmed) {
    return 'Enter a query before running the lookup.';
  }
  if (endpoint === 'clinvar') {
    return /^\d+$/.test(trimmed)
      ? null
      : 'ClinVar lookup requires a numeric variation ID (for example, 65979).';
  }
  if (endpoint === 'gnomad' || endpoint === 'protvar' || endpoint === 'myvariant' || endpoint === 'vep') {
    return isSingleSubstitutionGrch38(trimmed)
      ? null
      : 'This lookup requires a GRCh38 nuclear single-nucleotide substitution (for example, NC_000019.10:g.38500636C>T).';
  }
  if (
    endpoint === 'clingen' ||
    endpoint === 'g2p' ||
    endpoint === 'panelapp-uk' ||
    endpoint === 'panelapp-au' ||
    endpoint === 'cspec'
  ) {
    return isValidGeneSymbol(trimmed)
      ? null
      : 'Enter a valid gene symbol (for example, RYR1 or BRCA1).';
  }
  if (endpoint === 'registry') {
    if (build && build !== 'GRCh37' && build !== 'GRCh38') {
      return 'Choose GRCh37 or GRCh38 for the registry lookup.';
    }
    const parsed = recognizeVariantNotation(trimmed, build);
    if (parsed.buildConflict) return parsed.buildConflict;
    if (isBareCoordinate(trimmed) && !parsed.effectiveBuild) {
      return 'Choose GRCh37 or GRCh38 before checking a bare coordinate.';
    }
    if (parsed.status === 'needs_build') {
      return parsed.message ?? 'Choose GRCh37 or GRCh38 before checking a bare coordinate.';
    }
    if (parsed.status === 'problem' && parsed.message) return parsed.message;
  }
  return null;
}

export function identityDisplayName(identity: VariantIdentity): string | null {
  const coding = identity.coding ?? [];
  return identity.mane_select ?? coding[0] ?? identity.grch38 ?? identity.grch37 ?? null;
}

export function applyRegistryIdentity(file: CaseFile, identity: VariantIdentity): CaseFile {
  const display = identityDisplayName(identity) ?? file.variant;
  const existingGene = file.gene.trim();
  const identityGene = identity.gene?.trim() ?? '';
  const adoptIdentityGene =
    Boolean(identityGene) &&
    (!existingGene || existingGene.toUpperCase() === identityGene.toUpperCase());
  const nextGene = adoptIdentityGene ? identityGene.toUpperCase().slice(0, MAX_GENE_SYMBOL_CHARS) : file.gene;
  const geneChanged = nextGene.trim().toUpperCase() !== existingGene.toUpperCase();
  return {
    ...file,
    variant: display.slice(0, MAX_VARIANT_CHARS),
    gene: nextGene,
    gene_decision: geneChanged ? 'not_decided' : file.gene_decision,
    identity,
  };
}

export type ConditionMatch = 'same' | 'different' | 'unknown';

export function compareConditions(
  caseCondition: Condition | null | undefined,
  recordCondition: Condition | null | undefined,
): ConditionMatch {
  if (!caseCondition || !recordCondition) return 'unknown';
  const a = caseCondition.mondo?.trim();
  const b = recordCondition.mondo?.trim();
  if (a && isMondoId(a) && b && isMondoId(b)) {
    return a.toUpperCase() === b.toUpperCase() ? 'same' : 'different';
  }
  const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
  return normalize(caseCondition.name) === normalize(recordCondition.name) ? 'same' : 'unknown';
}

export function addObservation(file: CaseFile, obs: Observation): CaseFile {
  const existing = file.review?.observations ?? [];
  if (existing.length >= MAX_OBSERVATIONS) {
    throw new Error(`At most ${MAX_OBSERVATIONS} observations are allowed per case.`);
  }
  const cleanFinding = obs.finding.trim().slice(0, MAX_OBSERVATION_CHARS);
  if (isObservationAlreadyKept(file, cleanFinding)) {
    throw new Error('This observation is already kept in the case.');
  }
  const clean: Observation = {
    source: obs.source.trim().slice(0, MAX_OBSERVATION_CHARS),
    finding: cleanFinding,
    reason: obs.reason.trim().slice(0, MAX_OBSERVATION_CHARS),
    origin: obs.origin,
    verified: obs.verified,
    codes: [...new Set(obs.codes.map((c) => c.trim().slice(0, MAX_REVIEW_NAME_CHARS)).filter(Boolean))]
      .sort()
      .slice(0, MAX_REVIEW_ENTRIES),
    report: obs.report,
  };
  return {
    ...file,
    records: file.records,
    review: {
      decisions: { ...(file.review?.decisions ?? {}) },
      observations: [...existing, clean],
      facts: { ...(file.review?.facts ?? {}) },
    },
  };
}

export function removeObservation(file: CaseFile, index: number): CaseFile {
  const observations = (file.review?.observations ?? []).filter((_, i) => i !== index);
  return {
    ...file,
    review: {
      decisions: { ...(file.review?.decisions ?? {}) },
      ...(observations.length > 0 ? { observations } : {}),
      facts: { ...(file.review?.facts ?? {}) },
    },
  };
}

export function addRecord(file: CaseFile, record: SavedRecord): CaseFile {
  if (file.records.length >= MAX_RECORDS) {
    throw new Error(`At most ${MAX_RECORDS} lab reports are allowed per case.`);
  }
  return { ...file, records: [...file.records, record] };
}

export function removeRecord(file: CaseFile, index: number): CaseFile {
  const records = file.records.filter((_, i) => i !== index);
  const next: CaseFile = { ...file, records };
  if (file.review?.observations) {
    const observations = file.review.observations.map((observation) => {
      const { report } = observation;
      if (report === null || report < index) return observation;
      return { ...observation, report: report === index ? null : report - 1 };
    });
    next.review = { ...file.review, observations };
  }
  if (next.comparison_record !== undefined) {
    if (next.comparison_record === index) delete next.comparison_record;
    else if (next.comparison_record > index) next.comparison_record -= 1;
  }
  return next;
}

export function normalizeCaseForSave(file: CaseFile): CaseFile {
  const review = file.review;
  const decisions = review?.decisions ?? {};
  const facts = review?.facts ?? {};
  const observations = review?.observations ?? [];
  const hasReview =
    Object.keys(decisions).length > 0 ||
    Object.keys(facts).length > 0 ||
    observations.length > 0;

  const normalizedToday = file.today.map((item) => {
    const clean: typeof item = { code: item.code, strength: item.strength };
    if (item.situation) clean.situation = item.situation;
    if (item.gene_level) clean.gene_level = item.gene_level;
    const trimmedReason = item.reason?.trim();
    if (trimmedReason) clean.reason = trimmedReason;
    return clean;
  });

  const base: CaseFile = {
    format: file.format,
    app_version: file.app_version,
    saved_on: todayUtcDate(),
    rule_set: { id: file.rule_set.id, version: file.rule_set.version },
    variant: file.variant.trim(),
    gene: file.gene.trim(),
    gene_decision: file.gene_decision,
    today: normalizedToday,
    records: file.records.map((rec) => {
      const cleanRec: SavedRecord = {
        label: rec.label,
        year: rec.year,
        class: rec.class ?? null,
        criteria: rec.criteria,
      };
      if (rec.reported_tier) cleanRec.reported_tier = rec.reported_tier;
      if (rec.condition) cleanRec.condition = rec.condition;
      if (rec.source) cleanRec.source = rec.source;
      return cleanRec;
    }),
    identity: file.identity
      ? { ...file.identity, coding: file.identity.coding ?? [] }
      : null,
    condition: file.condition
      ? {
          name: file.condition.name.trim(),
          ...(file.condition.mondo?.trim() ? { mondo: file.condition.mondo.trim().toUpperCase() } : {}),
          inheritance: file.condition.inheritance,
        }
      : null,
  };

  if (file.comparison_record !== undefined) base.comparison_record = file.comparison_record;
  if (hasReview) {
    base.review = { decisions, ...(observations.length > 0 ? { observations } : {}), facts };
  }
  return base;
}

export function safeCaseFilename(file: CaseFile): string {
  const raw = file.variant.trim() || file.gene.trim() || 'case';
  const cleaned = raw.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64);
  return `${cleaned || 'case'}.classivar.json`;
}
