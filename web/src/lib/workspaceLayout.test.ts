import { describe, expect, it } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import type { CaseFile } from './types';
import { summarizeCaseContext } from './workspaceLayout';

const summary = (change: Partial<CaseFile>) => summarizeCaseContext({ ...REAL_RYR1_CASE, ...change });
const identity = REAL_RYR1_CASE.identity!;

describe('summarizeCaseContext', () => {
  it('shows the gene with the protein change of a checked variant', () => {
    expect(summary({})).toEqual({
      alleleId: 'CA024770',
      primaryLabel: 'RYR1',
      secondaryLabel: 'NP_000531.2:p.Arg2452Trp',
      conditionLabel: 'RYR1-related myopathy (MONDO:0100150)',
    });
    const fromCase = summary({ gene: ' BRCA1 ', identity: { ...identity, gene: ' ' } });
    expect(fromCase.primaryLabel).toBe('BRCA1');
  });

  it('falls back to the typed variant, then the gene, then says there is none', () => {
    const labels = (variant: string, gene: string) => {
      const { alleleId, primaryLabel, secondaryLabel } = summary({ identity: null, variant, gene });
      return [alleleId, primaryLabel, secondaryLabel];
    };
    expect(labels(' c.1A>G ', ' RYR1 ')).toEqual([null, 'c.1A>G', 'RYR1']);
    expect(labels('RYR1', 'RYR1')).toEqual([null, 'RYR1', null]);
    expect(labels('c.1A>G', '')).toEqual([null, 'c.1A>G', null]);
    expect(labels('', 'RYR1')).toEqual([null, 'RYR1', null]);
    expect(labels(' ', ' ')).toEqual([null, 'No variant entered', null]);
  });

  it('names the condition by what is known', () => {
    const label = (name: string, mondo?: string) =>
      summary({ condition: { name, mondo, inheritance: 'unknown' } }).conditionLabel;
    expect(label(' myopathy ')).toBe('myopathy');
    expect(label(' ', ' MONDO:0100150 ')).toBe('MONDO:0100150');
    expect(label('', '')).toBe('Condition not set');
    expect(summary({ condition: null }).conditionLabel).toBe('Condition not set');
  });
});
