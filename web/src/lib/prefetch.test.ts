import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLookupCache, performLookup } from './api';
import { EMPTY_CASE } from '../test-fixtures/variantIntake';
import type { VariantIdentity } from './types';
import {
  isSingleSubstitutionGrch38,
  prefetchForGene,
  prefetchForIdentity,
  readCachedGeneSuggestions,
  readCachedStepContext,
  subscribePrefetchState,
} from './prefetch';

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

function okFetch(dataByProvider: Record<string, Array<{ title: string; detail: string; disease_id?: string }>>) {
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

  it('recognizes only GRCh38 NC_ single-nucleotide substitutions', () => {
    expect(isSingleSubstitutionGrch38('NC_000012.12:g.111263815T>C')).toBe(true);
    expect(isSingleSubstitutionGrch38('NC_000017.11:g.43057063dup')).toBe(false);
    expect(isSingleSubstitutionGrch38('NC_000012.11:g.111701619T>C')).toBe(false);
    expect(isSingleSubstitutionGrch38(null)).toBe(false);
  });

  it('prefetches gene, GRCh38 SNV, and optional ClinVar endpoints into memory cache only', async () => {
    const fetchMock = okFetch({
      clingen: [{ title: 'Epilepsy', detail: 'Moderate · AD · MONDO:0100062', disease_id: 'MONDO:0100062' }],
      g2p: [{ title: 'CUX2-related DEE', detail: 'strong · monoallelic_autosomal · undetermined' }],
      'panelapp-uk': [{ title: 'DDG2P', detail: 'v8.3 · green (high) · MONOALLELIC' }],
      gnomad: [{ title: 'gnomAD v4.1', detail: 'Absent from gnomAD v4.1 exomes and genomes' }],
      protvar: [{ title: 'AlphaMissense (ProtVar)', detail: 'CUX2 O14529 (Tyr93His): 0.8583 (PATHOGENIC)' }],
      vep: [{ title: 'SIFT (Ensembl VEP)', detail: 'deleterious, score 0' }],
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
    expect(withClinVar).not.toContain('gnomad');
    expect(withClinVar).not.toContain('protvar');
    expect(withClinVar).not.toContain('vep');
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
      clingen: [{ title: 'Epilepsy', detail: 'Moderate · AD · MONDO:0100062', disease_id: 'MONDO:0100062' }],
      g2p: [{ title: 'CUX2-related DEE', detail: 'strong · monoallelic_autosomal · undetermined' }],
      'panelapp-uk': [{ title: 'DDG2P', detail: 'v8.3 · green (high) · MONOALLELIC' }],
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
        clingen: [{ title: 'Epilepsy', detail: 'Moderate · AD · MONDO:0100062', disease_id: 'MONDO:0100062' }],
        gnomad: [
          { title: 'gnomAD v4.1 exomes', detail: '1 of 1461264 alleles (AF 6.843e-7), 0 homozygotes' },
          { title: 'REVEL (gnomAD v4.1)', detail: 'Computational prediction · score 0.828' },
          { title: 'SpliceAI (gnomAD v4.1)', detail: 'Computational prediction · score 0.00' },
        ],
        protvar: [
          { title: 'AlphaMissense (ProtVar)', detail: 'CUX2 O14529 (Tyr93His): 0.8583 (PATHOGENIC)' },
          { title: 'popEVE (ProtVar)', detail: 'CUX2 O14529 (Tyr93His) · missense · score -3.824' },
          { title: 'EVE (ProtVar)', detail: 'CUX2 O14529 (Tyr93His) · missense · score 7.509' },
          { title: 'ESM-1v (ProtVar)', detail: 'CUX2 O14529 (Tyr93His) · missense · score -2.821' },
        ],
        vep: [
          { title: 'REVEL (Ensembl VEP)', detail: 'CUX2 NM_015267.4: score 0.828' },
          { title: 'SIFT (Ensembl VEP)', detail: 'deleterious_low_confidence, score 0' },
          { title: 'PubMed (Ensembl VEP)', detail: 'rs1045885107 is cited in 1 PubMed record' },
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

  it('buckets deterministically by endpoint/title and tracks failed prefetches', async () => {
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
              data: [{ title: 'popEVE (ProtVar)', detail: 'Score relative to population reference' }],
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
