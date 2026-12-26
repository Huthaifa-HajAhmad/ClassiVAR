import { useCachedLookup } from '../hooks/useCachedLookup';
import type { FoundResponse } from '../hooks/useLookupRun';
import { formatLookupAge } from '../lib/api';
import { isScoreHidden } from '../lib/predictionTool';
import { splitRepeatedScores } from '../lib/repeatedScores';
import type { LookupEndpoint, LookupItem } from '../lib/types';
import type { ActionNote } from './ActionNote';
import { LookupResultRow } from './LookupResultRow';

export interface LookupListProps {
  id: string;
  emptyText: string;
  actionLabel?: string;
  disabledActionLabel?: string;
  /** False when this record has nothing to act on: it then gets no button. */
  hasAction?: (item: LookupItem) => boolean;
  isActionDisabled?: (item: LookupItem, response: FoundResponse) => boolean;
  onAction?: (item: LookupItem, response: FoundResponse) => ActionNote | void;
  /** A source shown above: scores it gave with the same value are not repeated here. */
  sameScoresAs?: LookupEndpoint;
  /** The tool the curator chose. Until then the scores of a source stay hidden. */
  predictionTool?: string | null;
}

interface LookupResultListProps extends LookupListProps {
  query: string;
  response: FoundResponse;
  retrievedAtMs: number | null;
}

export function LookupResultList(props: LookupResultListProps) {
  const { id, response, retrievedAtMs, actionLabel, onAction, isActionDisabled, predictionTool } = props;
  const earlier = useCachedLookup(props.sameScoresAs, props.query);
  const waiting = response.data.some((item) => isScoreHidden(item, predictionTool));
  // Whether two sources agree is also a look at the scores, so it waits for the choice too.
  const { hidden, caption } = splitRepeatedScores(response.data, waiting ? null : earlier);
  const count = response.data.length;

  return (
    <div className="stack" aria-live="polite">
      <p className="t-caption">
        Source: {response.source} · Fetched {response.fetched_on}
        {retrievedAtMs === null ? '' : ` · ${formatLookupAge(retrievedAtMs)}`} · {count} record
        {count === 1 ? '' : 's'}
      </p>
      {waiting ? (
        <p className="t-caption">Prediction scores stay hidden until you choose one prediction tool.</p>
      ) : null}
      {caption ? <p className="t-caption">{caption}</p> : null}
      {count === 0 ? <p className="t-body muted">{props.emptyText}</p> : null}
      {count > hidden.length ? (
        <ul className="result-list">
          {response.data.map((item, idx) =>
            hidden.includes(idx) ? null : (
              <LookupResultRow
                key={`${item.title}-${idx}`}
                item={item}
                predictionTool={predictionTool}
                action={
                  actionLabel && onAction && (props.hasAction?.(item) ?? true)
                    ? {
                        id: `btn-lookup-action-${id}-${idx}`,
                        label: actionLabel,
                        doneLabel: props.disabledActionLabel ?? 'Kept',
                        done: Boolean(isActionDisabled?.(item, response)),
                        run: () => onAction(item, response),
                      }
                    : undefined
                }
              />
            ),
          )}
        </ul>
      ) : null}
    </div>
  );
}
