import { describe, expect, it } from 'vitest';
import { frequencyItem, scoreItem } from '../test-fixtures/lookupItems';
import { splitRepeatedScores } from './repeatedScores';

const gnomad = [frequencyItem('gnomAD v4.1 exomes', 6.843e-7), scoreItem('REVEL (gnomAD v4.1)', 'revel', 0.828), scoreItem('SpliceAI (gnomAD v4.1)', 'spliceai', 0)];
const vep = [scoreItem('REVEL (Ensembl VEP)', 'revel', 0.828), scoreItem('SpliceAI (Ensembl VEP)', 'spliceai', 0)];

describe('splitRepeatedScores', () => {
  it('hides a score that the earlier source gave with the same value, and names the tools', () => {
    expect(splitRepeatedScores(vep, gnomad)).toEqual({ hidden: [0, 1], caption: 'REVEL and SpliceAI: same values as gnomAD above.' });
  });

  it('shows both when the values differ, and says so', () => {
    const other = [scoreItem('REVEL (Ensembl VEP)', 'revel', 0.405), vep[1]!];
    expect(splitRepeatedScores(other, gnomad)).toEqual({
      hidden: [1],
      caption: 'SpliceAI: same value as gnomAD above. REVEL: the value differs from gnomAD above, so both are shown.',
    });
  });

  it('hides nothing while the earlier source has no answer', () => {
    expect(splitRepeatedScores(vep, null)).toEqual({ hidden: [], caption: null });
  });
});
