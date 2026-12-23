import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearRecentInputs,
  isRecentInputsEnabled,
  readRecentInputs,
  RECENT_DATA_KEY,
  RECENT_OPT_IN_KEY,
  recordRecentCondition,
  recordRecentGene,
  recordRecentVariant,
  setRecentInputsEnabled,
} from './recentInputs';

describe('recentInputs (opt-in and clearable)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('is disabled by default and writes nothing until explicitly opted in', () => {
    expect(isRecentInputsEnabled()).toBe(false);
    recordRecentVariant({ value: 'NM_000540.3:c.7354C>T', gene: 'RYR1' });
    recordRecentGene('RYR1');
    recordRecentCondition({
      name: 'RYR1-related myopathy',
      mondo: 'MONDO:0100150',
      inheritance: 'autosomal_recessive',
    });

    expect(window.localStorage.getItem(RECENT_OPT_IN_KEY)).toBeNull();
    expect(window.localStorage.getItem(RECENT_DATA_KEY)).toBeNull();
    expect(readRecentInputs()).toEqual({ variants: [], genes: [], conditions: [] });
  });

  it('records deduplicated recent variants, genes, and conditions once opted in', () => {
    setRecentInputsEnabled(true);
    expect(isRecentInputsEnabled()).toBe(true);

    recordRecentVariant({ value: '19-38500636-C-T', build: 'GRCh38', gene: 'RYR1' });
    recordRecentVariant({ value: 'NM_007294.4:c.5266dup', gene: 'BRCA1' });
    recordRecentVariant({ value: '19-38500636-C-T', build: 'GRCh38', gene: 'RYR1' });

    recordRecentGene('ryr1');
    recordRecentGene('BRCA1');
    recordRecentGene('RYR1');

    recordRecentCondition({
      name: 'RYR1-related myopathy',
      mondo: 'mondo:0100150',
      inheritance: 'autosomal_recessive',
    });

    const store = readRecentInputs();
    expect(store.variants.map((v) => v.value)).toEqual([
      '19-38500636-C-T',
      'NM_007294.4:c.5266dup',
    ]);
    expect(store.genes).toEqual(['RYR1', 'BRCA1']);
    expect(store.conditions).toEqual([
      expect.objectContaining({
        name: 'RYR1-related myopathy',
        mondo: 'MONDO:0100150',
        inheritance: 'autosomal_recessive',
      }),
    ]);
  });

  it('clears stored entries on clearRecentInputs and wipes data on opt-out', () => {
    setRecentInputsEnabled(true);
    recordRecentGene('RYR1');
    expect(readRecentInputs().genes).toEqual(['RYR1']);

    clearRecentInputs();
    expect(isRecentInputsEnabled()).toBe(true);
    expect(readRecentInputs()).toEqual({ variants: [], genes: [], conditions: [] });

    recordRecentGene('BRCA1');
    setRecentInputsEnabled(false);
    expect(isRecentInputsEnabled()).toBe(false);
    expect(window.localStorage.getItem(RECENT_DATA_KEY)).toBeNull();
    expect(readRecentInputs()).toEqual({ variants: [], genes: [], conditions: [] });
  });

  it('recovers gracefully from corrupt storage JSON', () => {
    window.localStorage.setItem(RECENT_OPT_IN_KEY, 'true');
    window.localStorage.setItem(RECENT_DATA_KEY, '{not valid json');
    expect(readRecentInputs()).toEqual({ variants: [], genes: [], conditions: [] });
  });
});
