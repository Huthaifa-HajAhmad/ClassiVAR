import type { Measure, PopulationCounts, Tool } from '../generated/lookup';
import { getCachedLookup, getLookupFailure, lookupCacheKey, performLookup } from './api';
import { isSingleSubstitutionGrch38, isValidGeneSymbol } from './caseHelpers';
import {
  geneLookupSuggestions,
  type ConditionSuggestion,
  type InheritanceSuggestion,
} from './intake';
import { GENE_ENDPOINTS, SUBSTITUTION_ENDPOINTS } from './lookupEndpoints';
import type { CaseFile, LookupEndpoint, VariantIdentity } from './types';

export { isSingleSubstitutionGrch38 };

export type PrefetchCategory = 'population' | 'variant-type' | 'predictors';

export interface CachedFinding {
  endpoint: LookupEndpoint;
  source: string;
  fetchedOn: string;
  title: string;
  detail: string;
  measure: Measure;
  population?: PopulationCounts;
  pmids: string[];
}

interface PrefetchTarget {
  endpoint: LookupEndpoint;
  query: string;
}

const inFlight = new Set<string>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

export function subscribePrefetchState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function geneTargets(symbol: string): PrefetchTarget[] {
  const gene = symbol.trim().toUpperCase();
  return isValidGeneSymbol(gene) ? GENE_ENDPOINTS.map((endpoint) => ({ endpoint, query: gene })) : [];
}

function substitutionTargets(hgvs: string | null): PrefetchTarget[] {
  if (!hgvs || !isSingleSubstitutionGrch38(hgvs)) return [];
  return SUBSTITUTION_ENDPOINTS.map((endpoint) => ({ endpoint, query: hgvs.trim() }));
}

function clinvarTargets(variation: number | null): PrefetchTarget[] {
  const isId = variation !== null && Number.isInteger(variation) && variation > 0;
  return isId ? [{ endpoint: 'clinvar', query: String(variation) }] : [];
}

function targetsForIdentity(identity: VariantIdentity | null | undefined): PrefetchTarget[] {
  if (!identity) return [];
  return [
    ...geneTargets(identity.gene ?? ''),
    ...substitutionTargets(identity.grch38),
    ...clinvarTargets(identity.clinvar_variation),
  ];
}

function runPrefetchTargets(targets: readonly PrefetchTarget[]): Promise<void> {
  const pending = targets.map(async ({ endpoint, query }) => {
    const key = lookupCacheKey(endpoint, query);
    if (getCachedLookup(endpoint, query) || inFlight.has(key)) return;
    inFlight.add(key);
    notifyListeners();
    try {
      await performLookup(endpoint, query);
    } catch {
      // Failed lookups stay uncached; each LookupCard reports errors on explicit check/retry.
    } finally {
      inFlight.delete(key);
      notifyListeners();
    }
  });
  return Promise.all(pending).then(() => undefined);
}

export function prefetchForGene(gene: string, skipEndpoint?: LookupEndpoint): Promise<void> {
  return runPrefetchTargets(geneTargets(gene).filter(({ endpoint }) => endpoint !== skipEndpoint));
}

export function prefetchForIdentity(identity: VariantIdentity | null | undefined): Promise<void> {
  return runPrefetchTargets(targetsForIdentity(identity));
}

export interface CachedGeneSummary {
  counts: Partial<Record<LookupEndpoint, number>>;
  conditions: ConditionSuggestion[];
  inheritances: InheritanceSuggestion[];
  loading: boolean;
}

export function readCachedGeneSuggestions(gene: string): CachedGeneSummary {
  const clean = gene.trim().toUpperCase();
  const counts: Partial<Record<LookupEndpoint, number>> = {};
  const conditions: ConditionSuggestion[] = [];
  const inheritances: InheritanceSuggestion[] = [];
  if (!clean || !isValidGeneSymbol(clean)) {
    return { counts, conditions, inheritances, loading: false };
  }
  let loading = false;
  for (const endpoint of GENE_ENDPOINTS) {
    if (inFlight.has(lookupCacheKey(endpoint, clean))) loading = true;
    const cached = getCachedLookup(endpoint, clean);
    if (!cached) continue;
    counts[endpoint] = cached.response.data.length;
    const suggested = geneLookupSuggestions(endpoint, cached.response);
    conditions.push(...suggested.conditions);
    inheritances.push(...suggested.inheritances);
  }
  return { counts, conditions, inheritances, loading };
}

const CATEGORY_OF_MEASURE: Record<Measure['kind'], PrefetchCategory> = {
  score: 'predictors',
  frequency: 'population',
  absent: 'population',
  no_coverage: 'population',
  citations: 'variant-type',
};

export interface CachedStepContext {
  readyCount: number;
  loadingCount: number;
  failedCount: number;
  totalEligible: number;
  byCategory: Record<PrefetchCategory, CachedFinding[]>;
}

/** The measured values one source gave for the variant, as far as they are in the cache. */
function cachedFindings(endpoint: LookupEndpoint, query: string): CachedFinding[] {
  const response = getCachedLookup(endpoint, query)?.response;
  if (!response) return [];
  const { source, fetched_on: fetchedOn, data } = response;
  return data.flatMap(({ title, detail, measure, population, pmids = [] }) =>
    measure ? [{ endpoint, source, fetchedOn, title, detail, measure, population, pmids: pmids.map(String) }] : [],
  );
}

/** Ensembl repeats scores that gnomAD already gave. */
function withoutRepeatedScores(findings: CachedFinding[]): CachedFinding[] {
  const scoredByGnomad = new Set<Tool>();
  for (const { endpoint, measure } of findings) {
    if (endpoint === 'gnomad' && measure.kind === 'score') scoredByGnomad.add(measure.tool);
  }
  return findings.filter(
    ({ endpoint, measure }) => !(endpoint === 'vep' && measure.kind === 'score' && scoredByGnomad.has(measure.tool)),
  );
}

function variantFindings(hgvs: string | null | undefined): CachedFinding[] {
  if (!hgvs || !isSingleSubstitutionGrch38(hgvs)) return [];
  return withoutRepeatedScores(SUBSTITUTION_ENDPOINTS.flatMap((endpoint) => cachedFindings(endpoint, hgvs.trim())));
}

export function readCachedStepContext(file: CaseFile): CachedStepContext {
  const byCategory: Record<PrefetchCategory, CachedFinding[]> = {
    population: [],
    'variant-type': [],
    predictors: [],
  };
  const targets = targetsForIdentity(file.identity);
  if (targets.length === 0 && isValidGeneSymbol(file.gene)) targets.push(...geneTargets(file.gene));
  let readyCount = 0;
  let loadingCount = 0;
  let failedCount = 0;
  for (const target of targets) {
    if (getCachedLookup(target.endpoint, target.query)) readyCount += 1;
    else if (inFlight.has(lookupCacheKey(target.endpoint, target.query))) loadingCount += 1;
    else if (getLookupFailure(target.endpoint, target.query)) failedCount += 1;
  }
  for (const finding of variantFindings(file.identity?.grch38)) {
    byCategory[CATEGORY_OF_MEASURE[finding.measure.kind]].push(finding);
  }
  return { readyCount, loadingCount, failedCount, totalEligible: targets.length, byCategory };
}
