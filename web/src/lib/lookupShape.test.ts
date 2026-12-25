import { describe, expect, it } from 'vitest';
import { clingenItem, scoreItem } from '../test-fixtures/lookupItems';
import { isLookupItems } from './lookupShape';

const revel = scoreItem('REVEL (gnomAD v4.1)', 'revel', 0.828);
const text = { title: 'REVEL (gnomAD v4.1)', detail: 'Computational prediction · score 0.828' };

describe('isLookupItems', () => {
  it('accepts records with the values of their source, and an empty answer', () => {
    expect(isLookupItems('gnomad', [revel])).toBe(true);
    expect(isLookupItems('clingen', [clingenItem('RYR1-related myopathy', null, 'autosomal_recessive')])).toBe(true);
    expect(isLookupItems('gnomad', [])).toBe(true);
  });

  it('refuses the answer of an older service, which sent only text', () => {
    expect(isLookupItems('gnomad', [revel, text])).toBe(false);
    expect(isLookupItems('clingen', [{ ...text, disease_id: 'MONDO:0100150' }])).toBe(false);
  });

  it('refuses damaged values', () => {
    const damaged = [
      null,
      { ...revel, title: 1 },
      { ...revel, measure: { kind: 'score', tool: 'revel', value: null } },
      { ...revel, measure: { kind: 'frequency', value: '0.1' } },
      { ...revel, pmids: null },
    ];
    for (const item of damaged) expect(isLookupItems('gnomad', [item]), JSON.stringify(item)).toBe(false);
    expect(isLookupItems('gnomad', {})).toBe(false);
  });

  it('accepts only https links', () => {
    const link = (url: string) => isLookupItems('cspec', [{ title: 'RYR1 specification', detail: 'v1', url }]);
    expect(link('https://cspec.genome.network/cspec/ui/svi/doc/GN012?version=2.0.0')).toBe(true);
    expect(link('javascript:alert(1)')).toBe(false);
  });
});
