import { describe, expect, it } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import type { VariantIdentity } from './types';
import {
  describeVariantEvidence,
  isSameAlleleIdentity,
  summarizeVariantEvidence,
  updateConditionWithDependencies,
} from './variantDependencies';

const counts = (appliedCriteria: number, reports: number, observations: number, decisions: number, facts: number) =>
  describeVariantEvidence({
    ...summarizeVariantEvidence(REAL_RYR1_CASE), appliedCriteria, reports, observations, decisions, facts,
  });

const EMPTY: VariantIdentity = {
  ...REAL_RYR1_CASE.identity!,
  allele_id: null, grch38: null, grch37: null, mane_select: null, clinvar_variation: null,
};
const same = (a: Partial<VariantIdentity>, b: Partial<VariantIdentity>) =>
  isSameAlleleIdentity({ ...EMPTY, ...a }, { ...EMPTY, ...b });

describe('describeVariantEvidence', () => {
  it('uses the singular for one and the plural for more, in a fixed order', () => {
    expect(counts(1, 1, 1, 1, 1)).toBe(
      '1 applied criterion, 1 lab report, 1 observation, 1 review decision, 1 guided fact',
    );
    expect(counts(2, 3, 4, 5, 6)).toBe(
      '2 applied criteria, 3 lab reports, 4 observations, 5 review decisions, 6 guided facts',
    );
  });

  it('leaves out what is missing', () => {
    expect(counts(0, 0, 2, 0, 0)).toBe('2 observations');
    expect(counts(0, 0, 0, 0, 0)).toBe('');
  });
});

describe('isSameAlleleIdentity', () => {
  it.each(['allele_id', 'grch38', 'grch37', 'mane_select'] as const)('compares %s without regard to case', (key) => {
    expect(same({ [key]: 'Abc1' }, { [key]: 'aBC1' })).toBe(true);
    expect(same({ [key]: 'Abc1' }, { [key]: 'Abc2' })).toBe(false);
    expect(same({ [key]: 'Abc1' }, {})).toBe(false);
  });

  it('lets the first name both have decide', () => {
    expect(same({ allele_id: 'CA1', grch38: 'x' }, { allele_id: 'CA2', grch38: 'x' })).toBe(false);
    expect(same({ allele_id: 'CA1', grch38: 'x' }, { grch38: 'x' })).toBe(true);
    expect(same({ grch37: 'x', clinvar_variation: 1 }, { grch37: 'x', clinvar_variation: 2 })).toBe(true);
  });

  it('uses the ClinVar number last, and never calls two unnamed variants the same', () => {
    expect(same({ clinvar_variation: 65979 }, { clinvar_variation: 65979 })).toBe(true);
    expect(same({ clinvar_variation: 65979 }, { clinvar_variation: 1 })).toBe(false);
    expect(same({ clinvar_variation: 65979 }, {})).toBe(false);
    expect(same({}, {})).toBe(false);
    expect(isSameAlleleIdentity(null, EMPTY)).toBe(false);
    expect(isSameAlleleIdentity(EMPTY, undefined)).toBe(false);
  });
});

describe('updateConditionWithDependencies', () => {
  const condition = REAL_RYR1_CASE.condition!;
  const decision = (next: typeof condition | null, before: typeof condition | null = condition) =>
    updateConditionWithDependencies({ ...REAL_RYR1_CASE, condition: before }, next).gene_decision;

  it('asks for the gene link again only when a part of the condition changed', () => {
    expect(decision({ ...condition })).toBe('established');
    expect(decision(null, null)).toBe('established');
    expect(decision({ name: '', inheritance: 'unknown' }, null)).toBe('established');
    expect(decision({ ...condition, name: 'other' })).toBe('not_decided');
    expect(decision({ ...condition, mondo: 'MONDO:0007783' })).toBe('not_decided');
    expect(decision({ ...condition, inheritance: 'x_linked' })).toBe('not_decided');
    expect(decision(null)).toBe('not_decided');
  });

  it('keeps a chosen report unless its condition is certainly different', () => {
    const compared = (next: typeof condition | null, comparison_record: number) =>
      updateConditionWithDependencies({ ...REAL_RYR1_CASE, comparison_record }, next).comparison_record;
    expect(compared(condition, 0)).toBeUndefined();
    expect(compared(condition, 1)).toBe(1);
    expect(compared(null, 0)).toBe(0);
    expect(compared(condition, 9)).toBe(9);
  });
});
