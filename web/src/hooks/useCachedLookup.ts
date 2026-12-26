import { useEffect, useState } from 'react';
import { getCachedLookup, getLookupFailure, subscribeLookupCache } from '../lib/api';
import type { LookupEndpoint, LookupItem } from '../lib/types';

/** The held answer of another source, or nothing when its latest request failed. */
export function useCachedLookup(endpoint: LookupEndpoint | undefined, query: string): LookupItem[] | null {
  const [, setTick] = useState(0);
  useEffect(() => subscribeLookupCache(() => setTick((n) => n + 1)), []);
  if (!endpoint || getLookupFailure(endpoint, query)) return null;
  return getCachedLookup(endpoint, query)?.response.data ?? null;
}
