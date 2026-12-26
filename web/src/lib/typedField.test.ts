import { describe, expect, it } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { typedField } from './typedField';

const file = REAL_RYR1_CASE;
const typedCondition = { name: 'RYR1-related', inheritance: 'unknown' as const };

describe('typedField', () => {
  it('names the text box an edit was typed in', () => {
    expect(typedField(file, { ...file, variant: 'NM_000540.3', identity: null })).toBe('variant');
    expect(typedField(file, { ...file, gene: 'RYR', gene_decision: 'not_decided' })).toBe('gene');
    expect(typedField(file, { ...file, condition: typedCondition })).toBe('condition name');
    expect(typedField({ ...file, condition: null }, { ...file, condition: typedCondition })).toBe('condition name');
    expect(typedField({ ...file, condition: typedCondition }, { ...file, condition: null })).toBe('condition name');
  });

  it('does not treat a checked variant or a chosen suggestion as typing', () => {
    expect(typedField(file, { ...file, variant: 'NM_000540.3:c.7354C>T' })).toBeNull();
    const chosen = { ...typedCondition, mondo: 'MONDO:0007783' };
    expect(typedField(file, { ...file, condition: chosen })).toBeNull();
    const withInheritance = { ...typedCondition, inheritance: 'autosomal_dominant' as const };
    expect(typedField(file, { ...file, condition: withInheritance })).toBeNull();
  });

  it('returns null when nothing was typed or something unrelated changed too', () => {
    expect(typedField(file, { ...file })).toBeNull();
    expect(typedField(file, { ...file, gene: 'RYR', today: [] })).toBeNull();
    const sameName = { ...file.condition!, mondo: undefined };
    expect(typedField(file, { ...file, condition: sameName })).toBeNull();
  });
});
