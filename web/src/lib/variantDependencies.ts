import type { CaseFile, Condition, VariantIdentity } from './types';
import { compareConditions, identityDisplayName, MAX_GENE_SYMBOL_CHARS, MAX_VARIANT_CHARS } from './caseHelpers';

export interface VariantEvidenceSummary {
  appliedCriteria: number;
  decisions: number;
  facts: number;
  observations: number;
  reports: number;
  total: number;
  hasAny: boolean;
}

export function summarizeVariantEvidence(file: CaseFile): VariantEvidenceSummary {
  const appliedCriteria = file.today.length;
  const decisions = Object.keys(file.review?.decisions ?? {}).length;
  const facts = Object.keys(file.review?.facts ?? {}).length;
  const observations = file.review?.observations?.length ?? 0;
  const reports = file.records.length;
  const total = appliedCriteria + decisions + facts + observations + reports;
  return { appliedCriteria, decisions, facts, observations, reports, total, hasAny: total > 0 };
}

export function describeVariantEvidence(summary: VariantEvidenceSummary): string {
  const parts: string[] = [];
  if (summary.appliedCriteria > 0) {
    parts.push(`${summary.appliedCriteria} applied ${summary.appliedCriteria === 1 ? 'criterion' : 'criteria'}`);
  }
  if (summary.reports > 0) {
    parts.push(`${summary.reports} lab ${summary.reports === 1 ? 'report' : 'reports'}`);
  }
  if (summary.observations > 0) {
    parts.push(`${summary.observations} ${summary.observations === 1 ? 'observation' : 'observations'}`);
  }
  if (summary.decisions > 0) {
    parts.push(`${summary.decisions} review ${summary.decisions === 1 ? 'decision' : 'decisions'}`);
  }
  if (summary.facts > 0) {
    parts.push(`${summary.facts} guided ${summary.facts === 1 ? 'fact' : 'facts'}`);
  }
  return parts.join(', ');
}

export function isSameAlleleIdentity(
  a: VariantIdentity | null | undefined,
  b: VariantIdentity | null | undefined,
): boolean {
  if (!a || !b) return false;
  if (a.allele_id && b.allele_id) return a.allele_id.toUpperCase() === b.allele_id.toUpperCase();
  if (a.grch38 && b.grch38) return a.grch38.toUpperCase() === b.grch38.toUpperCase();
  if (a.grch37 && b.grch37) return a.grch37.toUpperCase() === b.grch37.toUpperCase();
  if (a.mane_select && b.mane_select) return a.mane_select.toUpperCase() === b.mane_select.toUpperCase();
  if (a.clinvar_variation !== null && b.clinvar_variation !== null) {
    return a.clinvar_variation === b.clinvar_variation;
  }
  return false;
}

export function hasVariantEvidenceConflict(
  file: CaseFile,
  nextVariant: string,
  nextIdentity: VariantIdentity | null,
): boolean {
  if (!summarizeVariantEvidence(file).hasAny) return false;
  if (file.identity && nextIdentity) {
    return !isSameAlleleIdentity(file.identity, nextIdentity);
  }
  if (file.identity && !nextIdentity) {
    return nextVariant.trim().toLowerCase() !== file.variant.trim().toLowerCase();
  }
  if (!file.identity && nextIdentity) {
    const current = file.variant.trim().toLowerCase();
    const target = nextVariant.trim().toLowerCase();
    return Boolean(current) && current !== target;
  }
  return nextVariant.trim().toLowerCase() !== file.variant.trim().toLowerCase();
}

export function clearVariantDependentState(
  file: CaseFile,
  next: { variant: string; identity: VariantIdentity | null },
): CaseFile {
  const display = next.identity ? identityDisplayName(next.identity) ?? next.variant : next.variant;
  const nextGene = next.identity?.gene?.trim()
    ? next.identity.gene.trim().toUpperCase().slice(0, MAX_GENE_SYMBOL_CHARS)
    : file.gene;
  const geneChanged = nextGene.toUpperCase() !== file.gene.trim().toUpperCase();
  const updated: CaseFile = {
    ...file,
    variant: display.slice(0, MAX_VARIANT_CHARS),
    gene: nextGene,
    gene_decision: geneChanged ? 'not_decided' : file.gene_decision,
    identity: next.identity,
    today: [],
    records: [],
  };
  delete updated.comparison_record;
  delete updated.review;
  return updated;
}

export function needsIdentityClearConfirm(file: CaseFile): boolean {
  return Boolean(file.identity && file.today.some((item) => item.code === 'BA1'));
}

export function clearCheckedIdentity(file: CaseFile): CaseFile {
  const today = file.today.filter((item) => item.code !== 'BA1');
  return { ...file, identity: null, today };
}

export function updateConditionWithDependencies(
  file: CaseFile,
  nextCondition: Condition | null,
): CaseFile {
  const prev = file.condition;
  const changed =
    (prev?.name ?? '') !== (nextCondition?.name ?? '') ||
    (prev?.mondo ?? '') !== (nextCondition?.mondo ?? '') ||
    (prev?.inheritance ?? 'unknown') !== (nextCondition?.inheritance ?? 'unknown');

  const updated: CaseFile = {
    ...file,
    condition: nextCondition,
    gene_decision: changed ? 'not_decided' : file.gene_decision,
  };

  if (updated.comparison_record !== undefined) {
    const compared = file.records[updated.comparison_record];
    if (compared && compareConditions(nextCondition, compared.condition) === 'different') {
      delete updated.comparison_record;
    }
  }
  return updated;
}
