/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { rulesBundle } from '../reviewEngine';

const FILES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*', '!../{pkg,generated,test-fixtures}/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Clinical rules live in rules/acmg-amp-points.toml. A copy here would stay behind when the rules change. */
describe('clinical numbers in the web source', () => {
  function filesMatching(pattern: RegExp): string[] {
    return Object.entries(FILES).filter(([, text]) => pattern.test(text)).map(([path]) => path);
  }

  it('reads the source files', () => {
    expect(Object.keys(FILES).length).toBeGreaterThan(30);
  });

  it('copies no predictor or assay limit', () => {
    const { predictors, functional } = rulesBundle().helpers;
    const tables = functional ? [...predictors, functional] : predictors;
    const limits = tables.flatMap((table) => [...table.pathogenic, ...table.benign].map((cutoff) => cutoff.at));
    // Short numbers such as 0.5 also mean opacity or time, so only the precise ones are searched.
    const precise = limits.map(String).filter((limit) => /\.\d{3,}$/.test(limit));
    expect(precise.length).toBeGreaterThan(5);
    for (const limit of precise) {
      expect(filesMatching(new RegExp(`\\b${limit.replace('.', '\\.')}\\b`)), limit).toEqual([]);
    }
  });

  it('copies no points per strength and no class limits', () => {
    expect(filesMatching(/(very_strong|stand_alone|likely_?pathogenic|likely_?benign)['"]?\s*:\s*-?\d/i)).toEqual([]);
  });

  it('copies no list of criteria', () => {
    expect(filesMatching(/(['"](PVS1|P[SMP]\d|B[SPA]\d)['"]\s*,\s*){2}/)).toEqual([]);
  });
});
