import { INHERITANCE_LABELS, type ConditionSuggestion } from '../../lib/intake';
import { IconCheck } from '../Icons';

/** "Fills in the condition name, MONDO:… and autosomal recessive inheritance." */
function describeFill({ mondo, inheritance }: ConditionSuggestion): string {
  const parts = ['the condition name'];
  if (mondo) parts.push(mondo);
  if (inheritance !== 'unknown') {
    const label = INHERITANCE_LABELS[inheritance];
    parts.push(`${inheritance === 'x_linked' ? label : label.toLowerCase()} inheritance`);
  }
  const last = parts.pop()!;
  return `Fills in ${parts.length > 0 ? `${parts.join(', ')} and ${last}` : last}.`;
}

interface CurationCardProps {
  index: number;
  item: ConditionSuggestion;
  active: boolean;
  onApply: (suggestion: ConditionSuggestion) => void;
}

export function CurationCard({ index, item, active, onApply }: CurationCardProps) {
  return (
    <div className="cv-card choice-card">
      <div className="row">
        <strong className="t-body">{item.name}</strong>
        {item.mondo ? <span className="code-chip neutral">{item.mondo}</span> : null}
        {item.inheritance !== 'unknown' ? <span className="code-chip words neutral">{INHERITANCE_LABELS[item.inheritance]}</span> : null}
      </div>
      {/* Not `disabled` once used: that would take the keyboard focus away from the button just pressed. */}
      <button
        id={`btn-use-condition-suggestion-${index}`}
        type="button"
        className="btn secondary sm choice-action"
        aria-disabled={active}
        onClick={() => (active ? undefined : onApply(item))}
      >
        {active ? <>In use<IconCheck size={13} /></> : 'Use condition'}
      </button>
      <div className="span-all stack-1">
        <span className="t-caption">{describeFill(item)}</span>
        <span className="t-caption">
          Source: {item.source}
          {item.validityLabel ? ` · Rated ${item.validityLabel} (gene decision stays manual)` : ''}
        </span>
      </div>
    </div>
  );
}
