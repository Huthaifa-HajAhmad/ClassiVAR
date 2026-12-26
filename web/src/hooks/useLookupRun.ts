import { useEffect, useRef, useState } from 'react';
import { getCachedLookup, getLookupFailure, performLookup, subscribeLookupCache } from '../lib/api';
import { validateLookupQuery } from '../lib/caseHelpers';
import type { GenomeBuild, LookupEndpoint, LookupResponse } from '../lib/types';

export type FoundResponse = Extract<LookupResponse, { ok: true }>;
type FailedResponse = Extract<LookupResponse, { ok: false }>;

function heldState(endpoint: LookupEndpoint, query: string, build: GenomeBuild | undefined) {
  const message = getLookupFailure(endpoint, query, build);
  const failure: FailedResponse | null = message === null ? null : { ok: false, message };
  return { entry: getCachedLookup(endpoint, query, build), failure };
}

/** The held answer and the last failure of one query, also when another part of the page looked it up. */
function useHeldLookup(endpoint: LookupEndpoint, query: string, build: GenomeBuild | undefined) {
  const [held, setHeld] = useState(() => heldState(endpoint, query, build));
  useEffect(() => {
    const sync = () => setHeld(heldState(endpoint, query, build));
    sync();
    return subscribeLookupCache(sync);
  }, [endpoint, query, build]);
  return held;
}

/** A signal for the newest request; the request before it and any open one at unmount are stopped. */
function useLatestRequest() {
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);
  return () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return {
      signal: controller.signal,
      isStale: () => !mountedRef.current || controller.signal.aborted,
      isNewest: () => mountedRef.current && abortRef.current === controller,
    };
  };
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

export function useLookupRun(
  endpoint: LookupEndpoint,
  query: string,
  build: GenomeBuild | undefined,
  onSuccess?: (response: FoundResponse, meta: { cached: boolean }) => void,
  /** The source list at the top of the page already tells what it could not fetch. */
  failureShownAbove = false,
) {
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const held = useHeldLookup(endpoint, query, build);
  const startRequest = useLatestRequest();

  async function fetchHeld(bypassCache: boolean) {
    const cached = !bypassCache && Boolean(getCachedLookup(endpoint, query, build));
    const request = startRequest();
    setLoading(true);
    setAsked(true);
    try {
      const result = await performLookup(endpoint, query, build, request.signal, { bypassCache });
      // `performLookup` keeps a failure for the whole page, and `held` reads it from there.
      if (result.ok && !request.isStale()) onSuccess?.(result, { cached });
    } catch (err) {
      if (!isAbort(err)) throw err;
    } finally {
      if (request.isNewest()) setLoading(false);
    }
  }

  async function run(bypassCache = false) {
    const error = validateLookupQuery(endpoint, query, build);
    setValidationError(error);
    if (!error) await fetchHeld(bypassCache);
  }

  // An older answer never stands without the failure of its refresh, wherever else that is shown.
  const failure = failureShownAbove && !held.entry && !asked ? null : held.failure;
  return { entry: held.entry, loading, failure, validationError, run };
}
