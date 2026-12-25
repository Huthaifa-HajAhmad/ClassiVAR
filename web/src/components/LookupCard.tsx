import { useEffect, useRef, useState } from 'react';
import {
  ENDPOINT_LABELS,
  formatLookupAge,
  getCachedLookup,
  performLookup,
  subscribeLookupCache,
} from '../lib/api';
import { validateLookupQuery } from '../lib/caseHelpers';
import type {
  CachedLookupEntry,
  GenomeBuild,
  LookupEndpoint,
  LookupItem,
  LookupResponse,
} from '../lib/types';
import { IconRefresh, IconSearch } from './Icons';
import { LookupResultRow } from './LookupResultRow';

export interface LookupCardProps {
  id: string;
  endpoint: LookupEndpoint;
  query: string;
  build?: GenomeBuild;
  buttonLabel: string;
  emptyText: string;
  actionLabel?: string;
  disabledActionLabel?: string;
  isActionDisabled?: (item: LookupItem, response: Extract<LookupResponse, { ok: true }>) => boolean;
  hideResultsList?: boolean;
  /** The tool the curator chose. Until then the scores of a source stay hidden. */
  predictionTool?: string | null;
  onAction?: (item: LookupItem, response: Extract<LookupResponse, { ok: true }>) => void;
  onSuccess?: (response: Extract<LookupResponse, { ok: true }>, meta: { cached: boolean }) => void;
}

export function LookupCard(props: LookupCardProps) {
  return <LookupResults key={JSON.stringify([props.endpoint, props.query, props.build])} {...props} />;
}

function LookupResults({
  id,
  endpoint,
  query,
  build,
  buttonLabel,
  emptyText,
  actionLabel,
  disabledActionLabel = 'Kept',
  isActionDisabled,
  hideResultsList = false,
  predictionTool,
  onAction,
  onSuccess,
}: LookupCardProps) {
  const [cachedEntry, setCachedEntry] = useState<CachedLookupEntry | null>(() =>
    getCachedLookup(endpoint, query, build),
  );
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<Extract<LookupResponse, { ok: false }> | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [usedCacheHit, setUsedCacheHit] = useState(() => Boolean(getCachedLookup(endpoint, query, build)));
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  const serviceLabel = ENDPOINT_LABELS[endpoint];

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const sync = () => {
      const entry = getCachedLookup(endpoint, query, build);
      setCachedEntry(entry);
      if (entry) setFailure(null);
    };
    sync();
    return subscribeLookupCache(sync);
  }, [endpoint, query, build]);

  async function runLookup(bypassCache = false) {
    const error = validateLookupQuery(endpoint, query, build);
    if (error) {
      setValidationError(error);
      setFailure(null);
      return;
    }
    setValidationError(null);
    const hadCached = !bypassCache && Boolean(getCachedLookup(endpoint, query, build));
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const result = await performLookup(endpoint, query, build, controller.signal, { bypassCache });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (result.ok) {
        setFailure(null);
        setUsedCacheHit(hadCached);
        setCachedEntry(getCachedLookup(endpoint, query, build));
        onSuccessRef.current?.(result, { cached: hadCached });
      } else {
        setFailure(result);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!mountedRef.current || controller.signal.aborted) return;
      setFailure({ ok: false, message: `${serviceLabel} lookup failed.` });
    } finally {
      if (mountedRef.current && abortRef.current === controller) setLoading(false);
    }
  }

  const okResponse = cachedEntry?.response ?? null;
  const showRefresh = Boolean(okResponse && !failure);

  return (
    <div className="cv-card" id={`lookup-card-${id}`}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <span className="t-label">{serviceLabel}</span>
        {showRefresh ? (
          <button
            id={`btn-refresh-${id}`}
            type="button"
            className="btn secondary sm"
            disabled={loading}
            onClick={() => runLookup(true)}
          >
            <IconRefresh size={14} />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : (
          <button
            id={`btn-lookup-${id}`}
            type="button"
            className="btn secondary sm"
            disabled={loading}
            onClick={() => runLookup(false)}
          >
            <IconSearch size={14} />
            {loading ? 'Looking up…' : buttonLabel}
          </button>
        )}
      </div>

      {validationError ? (
        <div className="notice warning" role="alert">
          <span>{validationError}</span>
        </div>
      ) : null}

      {failure ? (
        <div className="notice warning" role="alert">
          <strong>Lookup failed — results could not be retrieved.</strong>
          <span>{failure.message}</span>
          <div className="row">
            <button
              id={`btn-retry-${id}`}
              type="button"
              className="btn secondary sm"
              disabled={loading}
              onClick={() => runLookup(true)}
            >
              <IconRefresh size={14} />
              Retry
            </button>
          </div>
        </div>
      ) : null}

      {okResponse && !failure && !hideResultsList ? (
        <div className="cv-sunken" aria-live="polite">
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
            <span className="t-caption">
              Source: {okResponse.source} · Fetched {okResponse.fetched_on}
              {cachedEntry ? ` · ${formatLookupAge(cachedEntry.retrievedAtMs)}` : ''}
              {usedCacheHit ? ' · Cached' : ''}
            </span>
            <span className="t-caption">
              {okResponse.data.length} record{okResponse.data.length === 1 ? '' : 's'}
            </span>
          </div>
          {okResponse.data.length === 0 ? (
            <p className="t-body" style={{ color: 'var(--muted-foreground)' }}>
              {emptyText}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {okResponse.data.map((item, idx) => {
                const action = actionLabel && onAction ? {
                  id: `btn-lookup-action-${id}-${idx}`,
                  label: actionLabel,
                  disabled: Boolean(isActionDisabled?.(item, okResponse)),
                  disabledLabel: disabledActionLabel,
                  onClick: () => onAction(item, okResponse),
                } : null;
                return <LookupResultRow key={`${item.title}-${idx}`} item={item} predictionTool={predictionTool} action={action} />;
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
