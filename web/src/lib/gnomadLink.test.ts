import { describe, expect, it } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { gnomadVariantUrl } from './gnomadLink';

describe('gnomadVariantUrl', () => {
  it('links to the variant by its GRCh38 position', () => {
    expect(gnomadVariantUrl(REAL_RYR1_CASE.identity?.grch38)).toBe(
      'https://gnomad.broadinstitute.org/variant/19-38500636-C-T?dataset=gnomad_r4',
    );
  });

  it('gives no link when the position cannot be written that way', () => {
    expect(gnomadVariantUrl(null)).toBeNull();
    expect(gnomadVariantUrl(REAL_RYR1_CASE.identity?.mane_select)).toBeNull();
  });
});
