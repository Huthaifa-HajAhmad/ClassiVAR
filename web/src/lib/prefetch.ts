import { getCachedLookup, getLookupFailure, lookupCacheKey, performLookup } from './api';
import { isSingleSubstitutionGrch38, isValidGeneSymbol } from './caseHelpers';
import {
  parseGeneLookupSuggestions,
  type ConditionSuggestion,
  type InheritanceSuggestion,
} from './intake';
import type { CaseFile, LookupEndpoint, VariantIdentity } from './types';

export { isSingleSubstitutionGrch38 };

export const GENE_PREFETCH_ENDPOINTS: readonly LookupEndpoint[] = [
  'clingen',
  'g2p',
  'panelapp-uk',
  'panelapp-au',
  'cspec',
];

export type PrefetchCategory = 'population' | 'variant-type' | 'predictors';

export interface CachedFinding {
  endpoint: LookupEndpoint;
  source: string;
  fetchedOn: string;
  title: string;
  detail: string;
  pmids: string[];
}

export interface PrefetchTarget {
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

export function targetsForIdentity(identity: VariantIdentity | null | undefined): PrefetchTarget[] {
  if (!identity) return [];
  const targets: PrefetchTarget[] = [];
  const gene = identity.gene?.trim().toUpperCase() ?? '';
  if (gene && isValidGeneSymbol(gene)) {
    for (const endpoint of GENE_PREFETCH_ENDPOINTS) {
      targets.push({ endpoint, query: gene });
    }
  }
  if (identity.grch38 && isSingleSubstitutionGrch38(identity.grch38)) {
    const hgvs = identity.grch38.trim();
    targets.push({ endpoint: 'gnomad', query: hgvs });
    targets.push({ endpoint: 'protvar', query: hgvs });
    targets.push({ endpoint: 'vep', query: hgvs });
  }
  if (typeof identity.clinvar_variation === 'number' && Number.isInteger(identity.clinvar_variation) && identity.clinvar_variation > 0) {
    targets.push({ endpoint: 'clinvar', query: String(identity.clinvar_variation) });
  }
  return targets;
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
  const clean = gene.trim().toUpperCase();
  if (!clean || !isValidGeneSymbol(clean)) return Promise.resolve();
  const targets = GENE_PREFETCH_ENDPOINTS
    .filter((ep) => ep !== skipEndpoint)
    .map((endpoint) => ({ endpoint, query: clean }));
  return runPrefetchTargets(targets);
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
  for (const endpoint of GENE_PREFETCH_ENDPOINTS) {
    if (inFlight.has(lookupCacheKey(endpoint, clean))) loading = true;
    const cached = getCachedLookup(endpoint, clean);
    if (!cached) continue;
    counts[endpoint] = cached.response.data.length;
    const parsed = parseGeneLookupSuggestions(endpoint, cached.response);
    conditions.push(...parsed.conditions);
    inheritances.push(...parsed.inheritances);
  }
  return { counts, conditions, inheritances, loading };
}

function classifyFinding(endpoint: 'gnomad' | 'protvar' | 'vep', title: string): PrefetchCategory {
  if (endpoint === 'protvar') return 'predictors';
  if (endpoint === 'gnomad') return title.startsWith('gnomAD') ? 'population' : 'predictors';
  if (/^(?:REVEL|SpliceAI)\b/i.test(title)) return 'predictors';
  return 'variant-type';
}

export interface CachedStepContext {
  readyCount: number;
  loadingCount: number;
  failedCount: number;
  totalEligible: number;
  byCategory: Record<PrefetchCategory, CachedFinding[]>;
}

function collectVariantFindings(
  hgvs: string | null | undefined,
  byCategory: Record<PrefetchCategory, CachedFinding[]>,
): void {
  if (!hgvs || !isSingleSubstitutionGrch38(hgvs)) return;
  const query = hgvs.trim();
  let hasGnomadRevel = false;
  let hasGnomadSpliceAi = false;
  for (const endpoint of ['gnomad', 'protvar', 'vep'] as const) {
    const cached = getCachedLookup(endpoint, query);
    if (!cached) continue;
    for (const item of cached.response.data) {
      if (endpoint === 'gnomad') {
        if (/^REVEL\b/i.test(item.title)) hasGnomadRevel = true;
        if (/^SpliceAI\b/i.test(item.title)) hasGnomadSpliceAi = true;
      }
      if (endpoint === 'vep') {
        if (/^(?:SIFT|PolyPhen|gnomAD|1000 Genomes)\b/i.test(item.title)) continue;
        if (hasGnomadRevel && /^REVEL\b/i.test(item.title)) continue;
        if (hasGnomadSpliceAi && /^SpliceAI\b/i.test(item.title)) continue;
      }
      const cat = classifyFinding(endpoint, item.title);
      byCategory[cat].push({
        endpoint,
        source: cached.response.source,
        fetchedOn: cached.response.fetched_on,
        title: item.title,
        detail: item.detail,
        pmids: (item.pmids ?? []).map(String),
      });
    }
  }
}

export function readCachedStepContext(file: CaseFile): CachedStepContext {
  const byCategory: Record<PrefetchCategory, CachedFinding[]> = {
    population: [],
    'variant-type': [],
    predictors: [],
  };
  const targets = targetsForIdentity(file.identity);
  if (targets.length === 0 && isValidGeneSymbol(file.gene)) {
    const gene = file.gene.trim().toUpperCase();
    for (const endpoint of GENE_PREFETCH_ENDPOINTS) targets.push({ endpoint, query: gene });
  }
  let readyCount = 0;
  let loadingCount = 0;
  let failedCount = 0;
  for (const target of targets) {
    if (getCachedLookup(target.endpoint, target.query)) readyCount += 1;
    else if (inFlight.has(lookupCacheKey(target.endpoint, target.query))) loadingCount += 1;
    else if (getLookupFailure(target.endpoint, target.query)) failedCount += 1;
  }
  collectVariantFindings(file.identity?.grch38, byCategory);
  return { readyCount, loadingCount, failedCount, totalEligible: targets.length, byCategory };
}
