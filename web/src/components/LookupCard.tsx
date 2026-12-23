import { useEffect, useRef, useState } from 'react';
import {
  ENDPOINT_LABELS,
  formatLookupAge,
  getCachedLookup,
  performLookup,
  subscribeLookupCache,
} from '../lib/api';
import { validateLookupQuery } from '../lib/caseHelpers';
import { scoreBadgeForItem } from '../lib/scoreBadge';
import type {
  CachedLookupEntry,
  GenomeBuild,
  LookupEndpoint,
  LookupItem,
  LookupResponse,
} from '../lib/types';
import { IconCheck, IconExternalLink, IconRefresh, IconSearch } from './Icons';
import { IdentityDetailsGrid } from './steps/IdentityDetailsGrid';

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
  onAction?: (item: LookupItem, response: Extract<LookupResponse, { ok: true }>) => void;
  onSuccess?: (response: Extract<LookupResponse, { ok: true }>, meta: { cached: boolean }) => void;
}

export function LookupCard(props: LookupCardProps) {
  return <LookupResults key={JSON.stringify([props.endpoint, props.query, props.build])} {...props} />;
}

function extractUrl(text: string): { cleanText: string; url: string | null } {
  const match = text.match(/\bhttps:\/\/[^\s]+/);
  if (!match) return { cleanText: text, url: null };
  const cleanText = text.replace(match[0], '').replace(/\s*·\s*$/, '').trim();
  return { cleanText, url: match[0] };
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
                const badge = item.identity ? null : scoreBadgeForItem(item.title, item.detail);
                const actionDisabled = Boolean(isActionDisabled?.(item, okResponse));
                const { cleanText, url } = extractUrl(item.detail);
                return (
                  <div key={`${item.title}-${idx}`} className="cv-card">
                    <div className="row" style={{ justifyContent: 'space-between', gap: '8px' }}>
                      <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                        <strong className="t-body">{item.title}</strong>
                        {badge ? <span className={`code-chip ${badge.cls}`}>{badge.label}</span> : null}
                      </div>
                      {actionLabel && onAction ? (
                        <button
                          id={`btn-lookup-action-${id}-${idx}`}
                          type="button"
                          className="btn secondary sm"
                          disabled={actionDisabled}
                          onClick={() => onAction(item, okResponse)}
                        >
                          {actionDisabled ? (
                            <>
                              <IconCheck size={13} />
                              {disabledActionLabel}
                            </>
                          ) : (
                            actionLabel
                          )}
                        </button>
                      ) : null}
                    </div>
                    {item.identity ? (
                      <IdentityDetailsGrid identity={item.identity} />
                    ) : (
                      <div className="row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <p className="t-caption" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                          {cleanText}
                        </p>
                        {url ? (
                          <a className="inline-link t-caption" href={url} target="_blank" rel="noreferrer">
                            Open source
                            <IconExternalLink size={12} />
                          </a>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
