import { useState } from 'react';
import { isScoreHidden } from '../lib/predictionTool';
import { badgeForItem, scoreContext } from '../lib/scoreBadge';
import type { LookupItem } from '../lib/types';
import { ActionNoteLine, type ActionNote } from './ActionNote';
import { IconCheck, IconExternalLink } from './Icons';
import { IdentityDetailsGrid } from './steps/IdentityDetailsGrid';

interface RowAction {
  id: string;
  label: string;
  doneLabel: string;
  done: boolean;
  run: () => ActionNote | void;
}

function RowDetail({ item }: { item: LookupItem }) {
  if (item.identity) return <IdentityDetailsGrid identity={item.identity} />;
  return (
    <>
      <p className="t-caption pre-wrap">{item.detail}</p>
      {item.url ? (
        <a className="inline-link t-caption" href={item.url} target="_blank" rel="noreferrer">
          Open source
          <IconExternalLink size={12} />
        </a>
      ) : null}
    </>
  );
}

interface LookupResultRowProps {
  item: LookupItem;
  predictionTool: string | null | undefined;
  action?: RowAction;
}

/** One record of a lookup. A hidden score shows only which source has it, and cannot be kept. */
export function LookupResultRow(props: LookupResultRowProps) {
  if (isScoreHidden(props.item, props.predictionTool)) {
    return (
      <li className="result-row">
        <strong className="t-body">{props.item.title}</strong>
        <span className="code-chip words neutral">Hidden</span>
      </li>
    );
  }
  return <ShownRow {...props} />;
}

function ShownRow({ item, predictionTool, action }: LookupResultRowProps) {
  const [note, setNote] = useState<ActionNote | null>(null);
  const badge = badgeForItem(item, predictionTool);
  const { looksAt, caveat } = scoreContext(item.measure);
  // A confirmation is only true while the result is still kept.
  const shownNote = note && (!note.ok || action?.done) ? note : null;

  return (
    <li className="result-row">
      <div className="row">
        <strong className="t-body">{item.title}</strong>
        {badge ? <span className={`code-chip words ${badge.cls}`}>{badge.label}</span> : null}
        {looksAt ? <span className="t-caption">{looksAt}</span> : null}
      </div>
      {/* Not `disabled` once done: that would take the keyboard focus away from the button just pressed. */}
      {action ? (
        <button
          id={action.id}
          type="button"
          className="btn secondary sm result-action"
          aria-disabled={action.done}
          onClick={() => (action.done ? undefined : setNote(action.run() ?? null))}
        >
          {action.done ? (
            <>
              {action.doneLabel}
              <IconCheck size={13} />
            </>
          ) : (
            action.label
          )}
        </button>
      ) : null}
      <div className="result-detail stack-1">
        <RowDetail item={item} />
        {caveat ? <p className="t-caption muted">{caveat}</p> : null}
      </div>
      <ActionNoteLine note={shownNote} />
    </li>
  );
}
