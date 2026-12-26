import { useLookupRun, type FoundResponse } from '../hooks/useLookupRun';
import { ENDPOINT_LABELS } from '../lib/api';
import type { GenomeBuild, LookupEndpoint } from '../lib/types';
import { LookupProblems, LookupRunButton } from './LookupControls';
import { LookupResultList, type LookupListProps } from './LookupResultList';

export interface LookupCardProps extends LookupListProps {
  endpoint: LookupEndpoint;
  query: string;
  build?: GenomeBuild;
  buttonLabel: string;
  hideResultsList?: boolean;
  /** The page has a source list at its top, which already tells what it could not fetch. */
  failureShownAbove?: boolean;
  onSuccess?: (response: FoundResponse, meta: { cached: boolean }) => void;
}

export function LookupCard(props: LookupCardProps) {
  return <LookupResults key={JSON.stringify([props.endpoint, props.query, props.build])} {...props} />;
}

function LookupResults(props: LookupCardProps) {
  const { id, endpoint, query, build, buttonLabel, hideResultsList = false } = props;
  const { entry, loading, failure, validationError, run } = useLookupRun(
    endpoint, query, build, props.onSuccess, props.failureShownAbove,
  );
  const response = entry?.response ?? null;
  const refresh = Boolean(response && !failure);

  return (
    <div className="cv-card" id={`lookup-card-${id}`}>
      <div className="row between">
        <span className="t-label">{ENDPOINT_LABELS[endpoint]}</span>
        <LookupRunButton id={id} label={buttonLabel} busy={loading} refresh={refresh} onRun={run} />
      </div>

      <LookupProblems id={id} validationError={validationError} failure={failure} busy={loading} onRun={run} />

      {response && !failure && !hideResultsList ? (
        <LookupResultList {...props} response={response} retrievedAtMs={entry?.retrievedAtMs ?? null} />
      ) : null}
    </div>
  );
}
