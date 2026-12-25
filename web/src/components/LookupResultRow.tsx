import { isScoreHidden } from '../lib/predictionTool';
import { badgeForItem } from '../lib/scoreBadge';
import type { LookupItem } from '../lib/types';
import { IconCheck, IconExternalLink } from './Icons';
import { IdentityDetailsGrid } from './steps/IdentityDetailsGrid';

export interface RowAction {
  id: string;
  label: string;
  disabled: boolean;
  disabledLabel: string;
  onClick: () => void;
}

/** One record of a lookup. A hidden score shows only which source has it. */
export function LookupResultRow({
  item,
  predictionTool,
  action,
}: {
  item: LookupItem;
  predictionTool: string | null | undefined;
  action: RowAction | null;
}) {
  if (isScoreHidden(item, predictionTool)) {
    return (
      <div className="cv-card">
        <strong className="t-body">{item.title}</strong>
        <p className="t-caption" style={{ margin: 0 }}>
          Score found. It stays hidden until you choose one prediction tool.
        </p>
      </div>
    );
  }
  const badge = badgeForItem(item, predictionTool);
  return (
    <div className="cv-card">
      <div className="row" style={{ justifyContent: 'space-between', gap: '8px' }}>
        <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
          <strong className="t-body">{item.title}</strong>
          {badge ? <span className={`code-chip ${badge.cls}`}>{badge.label}</span> : null}
        </div>
        {action ? <ActionButton {...action} /> : null}
      </div>
      {item.identity ? <IdentityDetailsGrid identity={item.identity} /> : <RowDetail item={item} />}
    </div>
  );
}

function ActionButton({ id, label, disabled, disabledLabel, onClick }: RowAction) {
  return (
    <button id={id} type="button" className="btn secondary sm" disabled={disabled} onClick={onClick}>
      {disabled ? (
        <>
          <IconCheck size={13} />
          {disabledLabel}
        </>
      ) : (
        label
      )}
    </button>
  );
}

function RowDetail({ item }: { item: LookupItem }) {
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
      <p className="t-caption" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
        {item.detail}
      </p>
      {item.url ? (
        <a className="inline-link t-caption" href={item.url} target="_blank" rel="noreferrer">
          Open source
          <IconExternalLink size={12} />
        </a>
      ) : null}
    </div>
  );
}
