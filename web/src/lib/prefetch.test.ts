import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache, performLookup } from './api';
import { EMPTY_CASE } from '../test-fixtures/variantIntake';
import { clingenItem, frequencyItem, g2pItem, panelItem, scoreItem } from '../test-fixtures/lookupItems';
import type { LookupItem, VariantIdentity } from './types';
import {
  prefetchForGene,
  prefetchForIdentity,
  readCachedGeneSuggestions,
  readCachedStepContext,
  subscribePrefetchState,
} from './prefetch';
import { variantSourcesFor } from './variantNotation';

const CUX2_IDENTITY: VariantIdentity = {
  allele_id: 'CA243579040',
  grch38: 'NC_000012.12:g.111263815T>C',
  grch37: 'NC_000012.11:g.111701619T>C',
  mane_select: 'NM_015267.4:c.277T>C',
  coding: [],
  protein: 'NP_056082.2:p.Tyr93His',
  gene: 'CUX2',
  clinvar_variation: null,
  dbsnp: 1045885107,
  checked_with: 'ClinGen Allele Registry',
  checked_on: '2026-12-22',
};

function okFetch(dataByProvider: Record<string, LookupItem[]>) {
  return vi.fn().mockImplementation(async (url: string) => {
    const provider = url.split('/').pop() ?? '';
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        source: provider,
        fetched_on: '2026-12-22',
        data: dataByProvider[provider] ?? [],
      }),
    };
  });
}

describe('context-aware prefetch and cache readers', () => {
  beforeEach(() => {
    clearLookupCache();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('names the sources that cover a change', () => {
    expect(variantSourcesFor(' NC_000012.12:g.111263815T>C ')).toEqual(['gnomad', 'protvar', 'vep']);
    expect(variantSourcesFor('NC_000017.11:g.43057065dup')).toEqual(['gnomad', 'vep']);
    expect(variantSourcesFor('NC_000012.11:g.111701619T>C')).toEqual([]);
    expect(variantSourcesFor(null)).toEqual([]);
  });

  it('shows the findings of a small duplication in the worksheets', async () => {
    const dup = { ...CUX2_IDENTITY, gene: null, grch38: 'NC_000017.11:g.43057065dup' };
    vi.stubGlobal('fetch', okFetch({
      gnomad: [frequencyItem('gnomAD v4.1 exomes', 6.9e-5, '101 of 1461732 alleles')],
      vep: [scoreItem('SpliceAI (Ensembl VEP)', 'spliceai', 0)],
    }));
    await prefetchForIdentity(dup);
    const { byCategory, totalEligible } = readCachedStepContext({ ...EMPTY_CASE, identity: dup });
    expect(totalEligible).toBe(2);
    expect(byCategory.population.map((f) => f.detail)).toEqual(['101 of 1461732 alleles']);
    expect(byCategory.predictors.map((f) => f.title)).toEqual(['SpliceAI (Ensembl VEP)']);
  });

  it('prefetches gene, GRCh38 SNV, and optional ClinVar endpoints into memory cache only', async () => {
    const fetchMock = okFetch({
      clingen: [clingenItem('Epilepsy', 'MONDO:0100062', 'autosomal_dominant')],
      g2p: [g2pItem('CUX2-related DEE', 'autosomal_dominant')],
      'panelapp-uk': [panelItem('DDG2P', 'autosomal_dominant')],
      gnomad: [{ title: 'gnomAD v4.1', detail: 'Absent from gnomAD v4.1 exomes and genomes', measure: { kind: 'absent' } }],
      protvar: [scoreItem('AlphaMissense (ProtVar)', 'alphamissense', 0.8583)],
      vep: [scoreItem('REVEL (Ensembl VEP)', 'revel', 0.828)],
    });
    vi.stubGlobal('fetch', fetchMock);
    const ticks: number[] = [];
    const unsub = subscribePrefetchState(() => ticks.push(1));

    await prefetchForIdentity(CUX2_IDENTITY);
    unsub();

    const called = fetchMock.mock.calls.map(([url]) => String(url).split('/').pop()).sort();
    expect(called).toEqual(['clingen', 'cspec', 'g2p', 'gnomad', 'panelapp-au', 'panelapp-uk', 'protvar', 'vep']);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(window.localStorage.length).toBe(0);

    // ClinVar is included only when clinvar_variation is a positive integer.
    fetchMock.mockClear();
    await prefetchForIdentity({ ...CUX2_IDENTITY, grch38: 'NC_000017.11:g.43057063dup', clinvar_variation: 17677 });
    const withClinVar = fetchMock.mock.calls.map(([url]) => String(url).split('/').pop());
    expect(withClinVar).toContain('clinvar');
    expect(withClinVar).toEqual(expect.arrayContaining(['gnomad', 'vep']));
    expect(withClinVar).not.toContain('protvar'); // it covers single-base changes only
  });

  it('skips ineligible fields cleanly without throwing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      prefetchForIdentity({ ...CUX2_IDENTITY, gene: 'bad gene!', grch38: null, clinvar_variation: null }),
    ).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('prefetches all five gene endpoints and aggregates cached suggestions and counts', async () => {
    const fetchMock = okFetch({
      clingen: [clingenItem('Epilepsy', 'MONDO:0100062', 'autosomal_dominant')],
      g2p: [g2pItem('CUX2-related DEE', 'autosomal_dominant')],
      'panelapp-uk': [panelItem('DDG2P', 'autosomal_dominant')],
      'panelapp-au': [],
      cspec: [],
    });
    vi.stubGlobal('fetch', fetchMock);

    await prefetchForGene('cux2');
    const summary = readCachedGeneSuggestions('CUX2');

    expect(summary.counts.clingen).toBe(1);
    expect(summary.counts.g2p).toBe(1);
    expect(summary.counts['panelapp-uk']).toBe(1);
    expect(summary.counts['panelapp-au']).toBe(0);
    expect(summary.counts.cspec).toBe(0);
    expect(summary.conditions.map((c) => c.name)).toEqual(['Epilepsy', 'CUX2-related DEE']);
    expect(summary.conditions[0]!.mondo).toBe('MONDO:0100062');
    expect(summary.inheritances.length).toBeGreaterThanOrEqual(1);
  });

  it('buckets cached gnomAD v4.1, ProtVar and VEP findings for guided Criteria steps and counts ready sources', async () => {
    vi.stubGlobal(
      'fetch',
      okFetch({
        clingen: [clingenItem('Epilepsy', 'MONDO:0100062', 'autosomal_dominant')],
        gnomad: [
          frequencyItem('gnomAD v4.1 exomes', 6.843e-7),
          scoreItem('REVEL (gnomAD v4.1)', 'revel', 0.828),
          scoreItem('SpliceAI (gnomAD v4.1)', 'spliceai', 0),
        ],
        protvar: [
          scoreItem('AlphaMissense (ProtVar)', 'alphamissense', 0.8583),
          scoreItem('popEVE (ProtVar)', 'popeve', -3.824),
          scoreItem('EVE (ProtVar)', 'eve', 7.509),
          scoreItem('ESM-1v (ProtVar)', 'esm1v', -2.821),
        ],
        vep: [
          scoreItem('REVEL (Ensembl VEP)', 'revel', 0.828),
          { title: 'PubMed (Ensembl VEP)', detail: 'rs1045885107 is cited in 1 PubMed record', measure: { kind: 'citations' }, pmids: [12059893] },
        ],
      }),
    );

    await performLookup('clingen', 'CUX2');
    await performLookup('gnomad', 'NC_000012.12:g.111263815T>C');
    await performLookup('protvar', 'NC_000012.12:g.111263815T>C');
    await performLookup('vep', 'NC_000012.12:g.111263815T>C');

    const ctx = readCachedStepContext({ ...EMPTY_CASE, gene: 'CUX2', identity: CUX2_IDENTITY });
    expect(ctx.readyCount).toBe(4);
    expect(ctx.totalEligible).toBe(8);
    expect(ctx.byCategory.population.map((f) => f.title)).toEqual(['gnomAD v4.1 exomes']);
    expect(ctx.byCategory.predictors.map((f) => f.title)).toEqual([
      'REVEL (gnomAD v4.1)',
      'SpliceAI (gnomAD v4.1)',
      'AlphaMissense (ProtVar)',
      'popEVE (ProtVar)',
      'EVE (ProtVar)',
      'ESM-1v (ProtVar)',
    ]);
    expect(ctx.byCategory['variant-type'].map((f) => f.title)).toEqual(['PubMed (Ensembl VEP)']);
  });

  it('sorts by what was measured, not by words in the text, and tracks failed prefetches', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.endsWith('/protvar')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              source: 'EMBL-EBI ProtVar',
              fetched_on: '2026-12-22',
              data: [scoreItem('popEVE (ProtVar)', 'popeve', -3.824, 'Score relative to population reference')],
            }),
          };
        }
        return {
          ok: false,
          status: 502,
          json: async () => ({ ok: false, message: 'Upstream unavailable' }),
        };
      }),
    );

    await prefetchForIdentity(CUX2_IDENTITY);
    const ctx = readCachedStepContext({ ...EMPTY_CASE, gene: 'CUX2', identity: CUX2_IDENTITY });
    expect(ctx.readyCount).toBe(1);
    expect(ctx.failedCount).toBe(7);
    expect(ctx.byCategory.predictors.map((f) => f.title)).toEqual(['popEVE (ProtVar)']);
    expect(ctx.byCategory.population).toEqual([]);
  });
});
