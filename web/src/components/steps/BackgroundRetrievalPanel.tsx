import { useSourceRuns, type SourceState } from '../../hooks/useSourceRuns';
import { ENDPOINT_LABELS } from '../../lib/api';
import type { LookupEndpoint } from '../../lib/types';
import { GeneRulesNote } from '../GeneRulesNote';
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

function statusWords({ available, loading, error, count }: SourceState): string {
  if (!available) return 'Not available for this variant';
  if (loading) return 'Checking…';
  if (error) return 'Failed';
  if (count === null) return 'Not checked yet';
  return `${count} record${count === 1 ? '' : 's'}`;
}

interface BackgroundRetrievalPanelProps {
  hgvsQuery: string;
  clinvarId: string;
  gene: string;
}

/** "Fetch" asks only the sources without an answer; "Refresh all" asks every source again. */
function FetchButtons({ eligible, onFetchMissing, onRefreshAll }: {
  eligible: SourceState[];
  onFetchMissing: () => void;
  onRefreshAll: () => void;
}) {
  const missing = eligible.filter((s) => s.count === null).length;
  const busy = eligible.some((s) => s.loading);
  return (
    <div className="row">
      {missing > 0 ? (
        <button id="btn-background-retrieve" type="button" className="btn secondary sm" disabled={busy} onClick={onFetchMissing}>
          <IconSearch size={14} />
          {busy ? 'Fetching…' : `Fetch ${missing} public source${missing === 1 ? '' : 's'}`}
        </button>
      ) : null}
      {missing < eligible.length ? (
        <button id="btn-background-refresh-all" type="button" className="btn secondary sm" disabled={busy} onClick={onRefreshAll}>
          <IconRefresh size={14} />
          Refresh all
        </button>
      ) : null}
    </div>
  );
}

function SourceFailure({ source, onRetry }: { source: SourceState; onRetry: (endpoint: LookupEndpoint) => void }) {
  if (!source.error) return null;
  return (
    <div className="notice warning" role="alert">
      <div className="notice-row">
        <span>{source.error}</span>
        <button
          id={`btn-bg-retry-${source.endpoint}`}
          type="button"
          className="btn secondary sm"
          onClick={() => onRetry(source.endpoint)}
        >
          <IconRefresh size={14} />
          Retry
        </button>
      </div>
    </div>
  );
}

export function BackgroundRetrievalPanel({ hgvsQuery, clinvarId, gene }: BackgroundRetrievalPanelProps) {
  const { sources, fetchMissing, refreshAll, retry } = useSourceRuns(hgvsQuery, clinvarId, gene);

  return (
    <div className="section" id="background-retrieval-section">
      <div className="row between">
        <h2 className="t-heading">Public source status</h2>
        <FetchButtons eligible={sources.filter((s) => s.available)} onFetchMissing={fetchMissing} onRefreshAll={refreshAll} />
      </div>

      <div className="source-status" aria-live="polite">
        {sources.map((source) => (
          <span key={source.endpoint} className={`status-chip${source.error ? ' failed' : ''}`}>
            <span>{SHORT_LABELS[source.endpoint] ?? ENDPOINT_LABELS[source.endpoint]}</span>
            <strong>{statusWords(source)}</strong>
          </span>
        ))}
      </div>

      {sources.map((source) => (
        <SourceFailure key={source.endpoint} source={source} onRetry={retry} />
      ))}

      <GeneRulesNote gene={gene} />
    </div>
  );
}
