import { useEffect, useRef, useState } from 'react';
import {
  ENDPOINT_LABELS,
  getCachedLookup,
  getLookupFailure,
  performLookup,
  subscribeLookupCache,
} from '../lib/api';
import { validateLookupQuery } from '../lib/caseHelpers';
import type { LookupEndpoint } from '../lib/types';

export interface SourceState {
  endpoint: LookupEndpoint;
  query: string;
  available: boolean;
  loading: boolean;
  error: string | null;
  /** Records in the held answer; null while there is none. */
  count: number | null;
}

interface Run {
  loading: boolean;
  error?: string;
}

const keyOf = (endpoint: LookupEndpoint, query: string) => `${endpoint}:${query}`;

function sourceState(endpoint: LookupEndpoint, rawQuery: string, runs: Record<string, Run>): SourceState {
  const query = rawQuery.trim();
  const available = validateLookupQuery(endpoint, rawQuery) === null;
  const held = available ? getCachedLookup(endpoint, query) : null;
  const run = runs[keyOf(endpoint, query)];
  // A failed refresh stays on screen although an older answer is still held.
  const error = available ? (getLookupFailure(endpoint, query) ?? (held ? null : (run?.error ?? null))) : null;
  return {
    endpoint,
    query,
    available,
    loading: Boolean(run?.loading),
    error,
    count: held ? held.response.data.length : null,
  };
}

/** Starts requests side by side. A new request for a source stops only the older one for the same source. */
function useAbortableStart(run: (source: SourceState, bypassCache: boolean, signal: AbortSignal) => Promise<void>) {
  const open = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const controllers = open.current;
    return () => controllers.forEach((controller) => controller.abort());
  }, []);
  return (list: SourceState[], bypassCache: boolean) => {
    for (const source of list) {
      const key = keyOf(source.endpoint, source.query);
      open.current.get(key)?.abort();
      const controller = new AbortController();
      open.current.set(key, controller);
      void run(source, bypassCache, controller.signal);
    }
  };
}

function queriesFor(hgvs: string, clinvarId: string, gene: string): Array<[LookupEndpoint, string]> {
  return [
    ['gnomad', hgvs],
    ['protvar', hgvs],
    ['vep', hgvs],
    ['clinvar', clinvarId],
    ['clingen', gene],
    ['g2p', gene],
    ['panelapp-uk', gene],
    ['panelapp-au', gene],
    ['cspec', gene],
  ];
}

export function useSourceRuns(hgvsQuery: string, clinvarId: string, gene: string) {
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const [, setTick] = useState(0);
  useEffect(() => subscribeLookupCache(() => setTick((n) => n + 1)), []);
  const sources = queriesFor(hgvsQuery, clinvarId, gene).map(([endpoint, query]) => sourceState(endpoint, query, runs));

  async function runSource({ endpoint, query }: SourceState, bypassCache: boolean, signal: AbortSignal) {
    const set = (run: Run) => setRuns((prev) => ({ ...prev, [keyOf(endpoint, query)]: run }));
    set({ loading: true });
    try {
      const result = await performLookup(endpoint, query, undefined, signal, { bypassCache });
      if (!signal.aborted) set({ loading: false, error: result.ok ? undefined : result.message });
    } catch {
      if (!signal.aborted) set({ loading: false, error: `${ENDPOINT_LABELS[endpoint]} lookup failed.` });
    }
  }

  const start = useAbortableStart(runSource);
  const eligible = sources.filter((s) => s.available);
  return {
    sources,
    fetchMissing: () => start(eligible.filter((s) => s.count === null), false),
    refreshAll: () => start(eligible, true),
    retry: (endpoint: LookupEndpoint) => start(eligible.filter((s) => s.endpoint === endpoint), true),
  };
}
