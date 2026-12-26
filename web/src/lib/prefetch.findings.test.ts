import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { frequencyItem, scoreItem } from '../test-fixtures/lookupItems';
import { clearLookupCache, performLookup } from './api';
import { prefetchForGene, prefetchForIdentity, readCachedStepContext } from './prefetch';
import type { LookupItem } from './types';

const identity = REAL_RYR1_CASE.identity!;
const HGVS = identity.grch38!;
type Answers = Record<string, LookupItem[]>;

/** Answer each source with its items and return the list of asked sources. */
function answerWith(answers: Answers): string[] {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const provider = url.split('/').pop() ?? '';
    asked.push(provider);
    const body = { ok: true, source: `${provider} source`, fetched_on: '2026-12-22', data: answers[provider] ?? [] };
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  }));
  return asked;
}

async function findings(answers: Answers) {
  answerWith(answers);
  for (const endpoint of ['vep', 'protvar', 'gnomad'] as const) await performLookup(endpoint, HGVS);
  return readCachedStepContext(REAL_RYR1_CASE).byCategory;
}

describe('findings and targets of a variant', () => {
  beforeEach(() => clearLookupCache());
  afterEach(() => vi.unstubAllGlobals());

  it('leaves out an Ensembl score only when gnomAD gave a score of the same tool', async () => {
    const { predictors } = await findings({
      gnomad: [scoreItem('REVEL (gnomAD)', 'revel', 0.8)],
      protvar: [scoreItem('AlphaMissense (ProtVar)', 'alphamissense', 0.9)],
      vep: [
        scoreItem('REVEL (VEP)', 'revel', 0.8),
        scoreItem('AlphaMissense (VEP)', 'alphamissense', 0.9),
        scoreItem('SpliceAI (VEP)', 'spliceai', 0),
      ],
    });
    expect(predictors.map((f) => f.title)).toEqual([
      'REVEL (gnomAD)', 'AlphaMissense (ProtVar)', 'AlphaMissense (VEP)', 'SpliceAI (VEP)',
    ]);
  });

  it('keeps the source and date of a finding', async () => {
    const frequency = frequencyItem('gnomAD v4.1 exomes', 6.843e-7);
    const byCategory = await findings({
      gnomad: [frequency],
      vep: [{ title: 'PubMed', detail: 'One record', measure: { kind: 'citations' }, pmids: [12059893] }],
    });
    expect(byCategory.population).toEqual([{
      endpoint: 'gnomad', source: 'gnomad source', fetchedOn: '2026-12-22', title: frequency.title,
      detail: frequency.detail, measure: frequency.measure, population: frequency.population, pmids: [],
    }]);
    expect(byCategory['variant-type'].map((f) => f.pmids)).toEqual([['12059893']]);
    expect(byCategory.predictors).toEqual([]);
  });

  it('asks ClinVar only for a positive whole number', async () => {
    const asked = answerWith({});
    for (const clinvar_variation of [0, -1, 1.5, null]) {
      await prefetchForIdentity({ ...identity, gene: null, grch38: null, clinvar_variation });
    }
    expect(asked).toEqual([]);
    await prefetchForIdentity({ ...identity, gene: null, grch38: null, clinvar_variation: 65979 });
    expect(asked).toEqual(['clinvar']);
    await prefetchForIdentity(null);
    expect(asked).toHaveLength(1);
  });

  it('asks for the gene first, then the change, then ClinVar', async () => {
    const asked = answerWith({});
    await prefetchForIdentity(identity);
    expect(asked).toEqual([
      'clingen', 'g2p', 'panelapp-uk', 'panelapp-au', 'cspec', 'gnomad', 'protvar', 'vep', 'clinvar',
    ]);
  });

  it('uses the typed gene only when the checked variant gives nothing to ask', () => {
    const eligible = (clinvar_variation: number | null) =>
      readCachedStepContext({
        ...REAL_RYR1_CASE, identity: { ...identity, gene: null, grch38: null, clinvar_variation },
      }).totalEligible;
    expect(eligible(null)).toBe(5);
    expect(eligible(65979)).toBe(1);
  });

  it('counts the sources of the typed gene when there is no checked variant', async () => {
    const typed = (gene: string) => readCachedStepContext({ ...REAL_RYR1_CASE, identity: null, gene });
    expect(typed(' ryr1 ').totalEligible).toBe(5);
    expect(typed('bad gene!').totalEligible).toBe(0);
    expect(typed('').totalEligible).toBe(0);
    expect(readCachedStepContext(REAL_RYR1_CASE).totalEligible).toBe(9);

    const asked = answerWith({});
    await prefetchForGene(' ryr1 ', 'g2p');
    expect(asked.sort()).toEqual(['clingen', 'cspec', 'panelapp-au', 'panelapp-uk']);
    expect(typed('RYR1')).toMatchObject({ readyCount: 4, loadingCount: 0, failedCount: 0 });
    await prefetchForGene('bad gene!');
    expect(asked).toHaveLength(4);
  });
});
