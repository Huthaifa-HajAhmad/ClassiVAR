import type { CaseFile, Condition, VariantIdentity } from './types';
import { conditionParts } from './conditionParts';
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
  const kinds: [count: number, one: string, many: string][] = [
    [summary.appliedCriteria, 'applied criterion', 'applied criteria'],
    [summary.reports, 'lab report', 'lab reports'],
    [summary.observations, 'observation', 'observations'],
    [summary.decisions, 'review decision', 'review decisions'],
    [summary.facts, 'guided fact', 'guided facts'],
  ];
  return kinds
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
    .join(', ');
}

/** The names of a variant, the most certain first: the first one both variants have decides. */
const ALLELE_NAMES = ['allele_id', 'grch38', 'grch37', 'mane_select'] as const;

export function isSameAlleleIdentity(
  a: VariantIdentity | null | undefined,
  b: VariantIdentity | null | undefined,
): boolean {
  if (!a || !b) return false;
  for (const key of ALLELE_NAMES) {
    const left = a[key];
    const right = b[key];
    if (left && right) return left.toUpperCase() === right.toUpperCase();
  }
  return a.clinvar_variation !== null && a.clinvar_variation === b.clinvar_variation;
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

function isConditionChanged(before: Condition | null | undefined, after: Condition | null): boolean {
  const old = conditionParts(before);
  const now = conditionParts(after);
  return old.name !== now.name || old.mondo !== now.mondo || old.inheritance !== now.inheritance;
}

/** True when the report chosen for the comparison is certainly about another condition. */
function comparesOtherCondition(file: CaseFile, condition: Condition | null): boolean {
  if (file.comparison_record === undefined) return false;
  const compared = file.records[file.comparison_record];
  return compared !== undefined && compareConditions(condition, compared.condition) === 'different';
}

export function updateConditionWithDependencies(
  file: CaseFile,
  nextCondition: Condition | null,
): CaseFile {
  const updated: CaseFile = {
    ...file,
    condition: nextCondition,
    gene_decision: isConditionChanged(file.condition, nextCondition) ? 'not_decided' : file.gene_decision,
  };
  if (comparesOtherCondition(file, nextCondition)) delete updated.comparison_record;
  return updated;
}
