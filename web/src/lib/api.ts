import type { LookupFound } from '../generated/lookup';
import { GENE_ENDPOINTS } from './lookupEndpoints';
import { isLookupItems } from './lookupShape';
import type {
  CachedLookupEntry,
  GenomeBuild,
  LookupEndpoint,
  LookupOptions,
  LookupRequest,
  LookupResponse,
  OutboundQueryDisclosure,
} from './types';

export const ENDPOINT_LABELS: Record<LookupEndpoint, string> = {
  registry: 'ClinGen Allele Registry',
  clinvar: 'ClinVar',
  clingen: 'ClinGen Gene-Disease Validity',
  g2p: 'Gene2Phenotype',
  'panelapp-uk': 'PanelApp England',
  'panelapp-au': 'PanelApp Australia',
  cspec: 'ClinGen gene rules (CSPEC)',
  gnomad: 'gnomAD v4.1',
  protvar: 'EMBL-EBI ProtVar',
  vep: 'Ensembl VEP (REVEL, SpliceAI & PubMed)',
};

const ENDPOINT_VALUE_TYPES: Record<LookupEndpoint, string> = {
  registry: 'variant notation or coordinate',
  clinvar: 'numeric ClinVar variation ID',
  clingen: 'gene symbol',
  g2p: 'gene symbol',
  'panelapp-uk': 'gene symbol',
  'panelapp-au': 'gene symbol',
  cspec: 'gene symbol',
  gnomad: 'GRCh38 NC_ genomic HGVS',
  protvar: 'GRCh38 NC_ genomic HGVS',
  vep: 'GRCh38 NC_ genomic HGVS',
};

// Strictly in-memory cache; never written to localStorage, sessionStorage, or offline asset caches.
const MAX_LOOKUP_CACHE_ENTRIES = 64;
const memoryCache = new Map<string, CachedLookupEntry>();
const lookupFailures = new Map<string, string>();
const cacheListeners = new Set<() => void>();

function normalizeLookupQuery(endpoint: LookupEndpoint, query: string): string {
  const trimmed = query.trim();
  return GENE_ENDPOINTS.includes(endpoint) ? trimmed.toUpperCase() : trimmed;
}

function writeFailureEntry(key: string, message: string): void {
  lookupFailures.delete(key);
  lookupFailures.set(key, message);
  while (lookupFailures.size > MAX_LOOKUP_CACHE_ENTRIES) {
    const oldest = lookupFailures.keys().next().value;
    if (oldest === undefined) break;
    lookupFailures.delete(oldest);
  }
}

function readCacheEntry(key: string): CachedLookupEntry | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry;
}

function writeCacheEntry(key: string, entry: CachedLookupEntry): void {
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  while (memoryCache.size > MAX_LOOKUP_CACHE_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest === undefined) break;
    memoryCache.delete(oldest);
  }
}

function notifyCacheListeners(): void {
  for (const listener of cacheListeners) {
    listener();
  }
}

export function lookupCacheKey(
  endpoint: LookupEndpoint,
  query: string,
  build?: GenomeBuild,
): string {
  return JSON.stringify([endpoint, normalizeLookupQuery(endpoint, query), build ?? null]);
}

export function getCachedLookup(
  endpoint: LookupEndpoint,
  query: string,
  build?: GenomeBuild,
): CachedLookupEntry | null {
  return readCacheEntry(lookupCacheKey(endpoint, query, build));
}

export function getLookupFailure(
  endpoint: LookupEndpoint,
  query: string,
  build?: GenomeBuild,
): string | null {
  return lookupFailures.get(lookupCacheKey(endpoint, query, build)) ?? null;
}

export function clearLookupCache(
  endpoint?: LookupEndpoint,
  query?: string,
  build?: GenomeBuild,
): void {
  if (endpoint !== undefined && query !== undefined) {
    const key = lookupCacheKey(endpoint, query, build);
    const removedCache = memoryCache.delete(key);
    const removedFailure = lookupFailures.delete(key);
    if (removedCache || removedFailure) {
      notifyCacheListeners();
    }
    return;
  }
  const hadAny = memoryCache.size > 0 || lookupFailures.size > 0;
  memoryCache.clear();
  lookupFailures.clear();
  if (hadAny) {
    notifyCacheListeners();
  }
}

export function subscribeLookupCache(listener: () => void): () => void {
  cacheListeners.add(listener);
  return () => {
    cacheListeners.delete(listener);
  };
}

export function formatLookupAge(retrievedAtMs: number, nowMs: number = Date.now()): string {
  const deltaSec = Math.max(0, Math.floor((nowMs - retrievedAtMs) / 1000));
  if (deltaSec < 45) return 'Just now';
  const deltaMin = Math.floor(deltaSec / 60);
  if (deltaMin < 60) return `${deltaMin} min ago`;
  const deltaHr = Math.floor(deltaMin / 60);
  if (deltaHr < 24) return `${deltaHr} hr ago`;
  const deltaDay = Math.floor(deltaHr / 24);
  return `${deltaDay} d ago`;
}

export function describeOutboundQuery(
  endpoint: LookupEndpoint,
  query: string,
  build?: GenomeBuild,
): OutboundQueryDisclosure {
  const provider = ENDPOINT_LABELS[endpoint];
  const valueType = ENDPOINT_VALUE_TYPES[endpoint];
  const trimmed = query.trim();
  const buildSuffix = build ? ` (${build})` : '';
  const summary = trimmed
    ? `Sends only ${valueType} (${trimmed}${buildSuffix}) to ${provider}.`
    : `Sends only the ${valueType} to ${provider}.`;
  return { endpoint, provider, valueType, value: trimmed, build, summary };
}

function notReachable(endpoint: LookupEndpoint): string {
  return (
    `${ENDPOINT_LABELS[endpoint]} lookup failed: the lookup service is not reachable. ` +
    'Nothing was looked up and your case is unchanged. Try again. ' +
    '(Developers: start it with cargo run -p classivar-api.)'
  );
}

/** A proxy in front of a service that does not answer sends these without a readable body. */
const NO_ANSWER_STATUSES = new Set([500, 502, 503, 504]);

function unreadableMessage(endpoint: LookupEndpoint, status: number): string {
  return NO_ANSWER_STATUSES.has(status)
    ? notReachable(endpoint)
    : `${ENDPOINT_LABELS[endpoint]} lookup failed with HTTP ${status} (unreadable response).`;
}

/** The body of an answer, or undefined when it is not JSON. */
async function readPayload(response: Response, signal: AbortSignal | undefined): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    // Leaving the page can stop the request while its answer still arrives. That is not a failure.
    signal?.throwIfAborted();
    return undefined;
  }
}

function isAnswer(payload: unknown): payload is LookupResponse {
  return typeof payload === 'object' && payload !== null && 'ok' in payload && typeof payload.ok === 'boolean';
}

function isComplete(endpoint: LookupEndpoint, answer: LookupFound): boolean {
  return (
    isLookupItems(endpoint, answer.data) &&
    typeof answer.source === 'string' &&
    typeof answer.fetched_on === 'string'
  );
}

/** The answer when it has the expected shape; otherwise a failure that says what is wrong with it. */
function checkAnswer(endpoint: LookupEndpoint, payload: unknown, status: number): LookupResponse {
  const label = ENDPOINT_LABELS[endpoint];
  const failed: LookupResponse = { ok: false, message: `${label} lookup failed with HTTP ${status}.` };
  if (!isAnswer(payload)) return failed;
  if (payload.ok) {
    return isComplete(endpoint, payload)
      ? payload
      : { ok: false, message: `${label} returned an unexpected response shape.` };
  }
  const { message } = payload;
  return typeof message === 'string' && message.trim() ? { ok: false, message } : failed;
}

/** Asks the service once. A request that the app stopped itself throws; every other problem is a failed answer. */
async function askService(
  endpoint: LookupEndpoint,
  body: LookupRequest,
  signal: AbortSignal | undefined,
): Promise<LookupResponse> {
  let response: Response;
  try {
    response = await fetch(`/api/v1/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal,
    });
  } catch {
    signal?.throwIfAborted();
    return { ok: false, message: notReachable(endpoint) };
  }
  const payload = await readPayload(response, signal);
  return payload === undefined
    ? { ok: false, message: unreadableMessage(endpoint, response.status) }
    : checkAnswer(endpoint, payload, response.status);
}

export async function performLookup(
  endpoint: LookupEndpoint,
  query: string,
  build?: GenomeBuild,
  signal?: AbortSignal,
  options?: LookupOptions,
): Promise<LookupResponse> {
  const trimmed = normalizeLookupQuery(endpoint, query);
  const cacheKey = lookupCacheKey(endpoint, trimmed, build);
  const cached = options?.bypassCache ? null : readCacheEntry(cacheKey);
  if (cached) return cached.response;

  const response = await askService(endpoint, build ? { query: trimmed, build } : { query: trimmed }, signal);
  if (response.ok) {
    lookupFailures.delete(cacheKey);
    const retrievedAtMs = options?.nowMs ?? Date.now();
    writeCacheEntry(cacheKey, { endpoint, query: trimmed, build, response, retrievedAtMs });
  } else {
    writeFailureEntry(cacheKey, response.message);
  }
  notifyCacheListeners();
  return response;
}
