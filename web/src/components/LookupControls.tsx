import { IconRefresh, IconSearch } from './Icons';

/** Looks a source up, or asks again once there is an answer. */
export function LookupRunButton({ id, label, busy, refresh, onRun }: {
  /** The end of the element id, for example `gnomad`. */
  id: string;
  label: string;
  busy: boolean;
  refresh: boolean;
  onRun: (bypassCache: boolean) => void;
}) {
  const idle = refresh ? 'Refresh' : label;
  const running = refresh ? 'Refreshing…' : 'Looking up…';
  return (
    <button
      id={`btn-${refresh ? 'refresh' : 'lookup'}-${id}`}
      type="button"
      className="btn secondary sm"
      disabled={busy}
      onClick={() => onRun(refresh)}
    >
      {refresh ? <IconRefresh size={14} /> : <IconSearch size={14} />}
      {busy ? running : idle}
    </button>
  );
}

export function LookupProblems({ id, validationError, failure, busy, onRun }: {
  id: string;
  validationError: string | null;
  failure: { message: string } | null;
  busy: boolean;
  onRun: (bypassCache: boolean) => void;
}) {
  return (
    <>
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
              disabled={busy}
              onClick={() => onRun(true)}
            >
              <IconRefresh size={14} />
              Retry
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
