import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ENDPOINT_LABELS,
  getCachedLookup,
  getLookupFailure,
  performLookup,
  subscribeLookupCache,
} from '../../lib/api';
import { validateLookupQuery } from '../../lib/caseHelpers';
import type { LookupEndpoint } from '../../lib/types';
import { IconRefresh, IconSearch } from '../Icons';

const SHORT_LABELS: Partial<Record<LookupEndpoint, string>> = {
  gnomad: 'gnomAD v4.1',
  protvar: 'ProtVar',
  vep: 'REVEL & SpliceAI',
  clinvar: 'ClinVar',
  clingen: 'ClinGen',
  g2p: 'G2P',
  'panelapp-uk': 'PanelApp UK',
  'panelapp-au': 'PanelApp AU',
  cspec: 'CSPEC',
};

interface PlannedTarget {
  endpoint: LookupEndpoint;
  query: string;
  valid: boolean;
}

interface SourceRunState {
  status: 'idle' | 'loading' | 'done' | 'failed';
  count?: number;
  error?: string;
}

interface BackgroundRetrievalPanelProps {
  hgvsQuery: string;
  clinvarId: string;
  gene: string;
}

export function BackgroundRetrievalPanel({
  hgvsQuery,
  clinvarId,
  gene,
}: BackgroundRetrievalPanelProps) {
  const [runs, setRuns] = useState<Record<string, SourceRunState>>({});
  const [, setCacheTick] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const retryAbortRef = useRef<AbortController | null>(null);

  const targets: PlannedTarget[] = useMemo(() => {
    const candidates: Array<{ endpoint: LookupEndpoint; query: string }> = [
      { endpoint: 'gnomad', query: hgvsQuery },
      { endpoint: 'protvar', query: hgvsQuery },
      { endpoint: 'vep', query: hgvsQuery },
      { endpoint: 'clinvar', query: clinvarId },
      { endpoint: 'clingen', query: gene },
      { endpoint: 'g2p', query: gene },
      { endpoint: 'panelapp-uk', query: gene },
      { endpoint: 'panelapp-au', query: gene },
      { endpoint: 'cspec', query: gene },
    ];
    return candidates.map(({ endpoint, query }) => ({
      endpoint,
      query: query.trim(),
      valid: validateLookupQuery(endpoint, query) === null,
    }));
  }, [hgvsQuery, clinvarId, gene]);

  const eligible = useMemo(() => targets.filter((t) => t.valid), [targets]);

  useEffect(() => {
    const unsub = subscribeLookupCache(() => setCacheTick((n) => n + 1));
    return () => {
      unsub();
      abortRef.current?.abort();
      retryAbortRef.current?.abort();
    };
  }, []);

  const targetKey = (t: PlannedTarget) => `${t.endpoint}:${t.query}`;

  async function runTarget(target: PlannedTarget, bypassCache: boolean, signal?: AbortSignal) {
    const key = targetKey(target);
    const activeSignal = signal ?? new AbortController().signal;
    setRuns((prev) => ({ ...prev, [key]: { status: 'loading' } }));
    try {
      const result = await performLookup(target.endpoint, target.query, undefined, activeSignal, { bypassCache });
      if (activeSignal.aborted) return;
      if (result.ok) {
        setRuns((prev) => ({ ...prev, [key]: { status: 'done', count: result.data.length } }));
      } else {
        setRuns((prev) => ({ ...prev, [key]: { status: 'failed', error: result.message } }));
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setRuns((prev) => ({
        ...prev,
        [key]: { status: 'failed', error: `${ENDPOINT_LABELS[target.endpoint]} lookup failed.` },
      }));
    }
  }

  async function handleRetrieve(list: PlannedTarget[], bypassCache: boolean) {
    if (list.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    await Promise.all(list.map((t) => runTarget(t, bypassCache, controller.signal)));
  }

  function handleRetry(target: PlannedTarget) {
    retryAbortRef.current?.abort();
    const controller = new AbortController();
    retryAbortRef.current = controller;
    void runTarget(target, true, controller.signal);
  }

  const anyLoading = eligible.some((t) => runs[targetKey(t)]?.status === 'loading');
  const uncachedEligible = eligible.filter((t) => !getCachedLookup(t.endpoint, t.query));
  const anyCached = uncachedEligible.length < eligible.length;
  const failureOf = (t: PlannedTarget): string | null => {
    if (getCachedLookup(t.endpoint, t.query)) return null;
    const run = runs[targetKey(t)];
    if (run?.status === 'failed') return run.error ?? `${ENDPOINT_LABELS[t.endpoint]} lookup failed.`;
    return getLookupFailure(t.endpoint, t.query);
  };
  const failedTargets = eligible.filter((t) => Boolean(failureOf(t)));

  return (
    <div className="section" id="background-retrieval-section">
      <div className="cv-card" style={{ gap: '10px' }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h2 className="t-heading">Public source status</h2>
          </div>
          <div className="row" style={{ gap: '6px' }}>
            {uncachedEligible.length > 0 ? (
              <button
                id="btn-background-retrieve"
                type="button"
                className="btn primary sm"
                disabled={anyLoading}
                onClick={() => handleRetrieve(uncachedEligible, false)}
              >
                <IconSearch size={14} />
                {anyLoading
                  ? 'Fetching…'
                  : `Fetch ${uncachedEligible.length} public source${uncachedEligible.length === 1 ? '' : 's'}`}
              </button>
            ) : null}
            {anyCached ? (
              <button
                id="btn-background-refresh-all"
                type="button"
                className="btn secondary sm"
                disabled={anyLoading}
                onClick={() => handleRetrieve(eligible, true)}
              >
                <IconRefresh size={14} />
                Refresh all
              </button>
            ) : null}
          </div>
        </div>

        <div className="status-pill-row" aria-live="polite">
          {targets.map((target) => {
            const key = targetKey(target);
            const cached = target.valid ? getCachedLookup(target.endpoint, target.query) : null;
            const run = runs[key];
            const failed = target.valid && Boolean(failureOf(target));
            const label = SHORT_LABELS[target.endpoint] ?? ENDPOINT_LABELS[target.endpoint];
            const status = !target.valid
              ? '—'
              : run?.status === 'loading'
                ? '…'
                : failed
                  ? 'Failed'
                  : cached
                    ? `${cached.response.data.length}`
                    : 'Ready';
            return (
              <span
                key={target.endpoint}
                className={`status-chip${failed ? ' failed' : ''}`}
              >
                <span>{label}</span>
                <strong className="t-figure">{status}</strong>
              </span>
            );
          })}
        </div>

        {failedTargets.map((target) => {
          return (
            <div key={`err-${target.endpoint}`} className="notice warning" role="alert">
              <div className="notice-row">
                <span>{failureOf(target)}</span>
                <button
                  id={`btn-bg-retry-${target.endpoint}`}
                  type="button"
                  className="btn secondary sm"
                  onClick={() => handleRetry(target)}
                >
                  <IconRefresh size={14} />
                  Retry
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
