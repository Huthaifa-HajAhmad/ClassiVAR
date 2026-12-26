import { describe, expect, it } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { ALT_RYR1_IDENTITY, BRCA1_IDENTITY } from '../test-fixtures/variantIntake';
import { isUnchangedAllele } from './variantNotation';

describe('isUnchangedAllele', () => {
  it('finds an allele that equals the reference, and leaves real changes alone', () => {
    expect(isUnchangedAllele(ALT_RYR1_IDENTITY)).toBe(true);
    expect(isUnchangedAllele(REAL_RYR1_CASE.identity!)).toBe(false);
    expect(isUnchangedAllele(BRCA1_IDENTITY)).toBe(false);
  });

  it('reads the transcript form when there is no genomic one, and reference equal to alternate', () => {
    const bare = { ...ALT_RYR1_IDENTITY, grch38: null, grch37: null };
    expect(isUnchangedAllele(bare)).toBe(true);
    expect(isUnchangedAllele({ ...bare, mane_select: 'NM_000540.3:c.7354C>C' })).toBe(true);
    expect(isUnchangedAllele({ ...bare, mane_select: null })).toBe(false);
  });

  it('does not treat an unchanged protein (synonymous change) as an unchanged allele', () => {
    expect(isUnchangedAllele({ ...REAL_RYR1_CASE.identity!, protein: 'NP_000531.2:p.Arg2452=' })).toBe(false);
  });
});
