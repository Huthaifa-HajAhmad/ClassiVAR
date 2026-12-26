import { formatStrength, joinCodes } from '../../lib/criteria';
import type { EvidenceReading } from '../../reviewEngine';
import { IconCheck } from '../Icons';
import type { HelperActions } from './HelperLocusForms';

interface HelperReadingBarProps {
  id: string;
  reading: EvidenceReading;
  reason: string;
  actions: HelperActions;
  disabled?: boolean;
}

interface ConflictProps extends HelperReadingBarProps {
  rivals: string[];
}

function KeptRivals({ id, reading, actions, rivals }: ConflictProps) {
  const what = `${reading.code} ${formatStrength(reading.strength)}`;
  return (
    <div className="row">
      <span className="t-caption">
        You kept {joinCodes(rivals)}; {what} is not applied.
      </span>
      <button
        id={`${id}-reconsider`}
        type="button"
        className="btn quiet sm"
        aria-label={`Show the ${reading.code} proposal again`}
        onClick={() => actions.onReconsider(reading.code)}
      >
        Reconsider
      </button>
    </div>
  );
}

function RivalChoice({ id, reading, reason, actions, rivals, disabled }: ConflictProps) {
  const what = `${reading.code} ${formatStrength(reading.strength)}`;
  const names = joinCodes(rivals);
  return (
    <div className="stack">
      <span className="t-caption">
        {names} {rivals.length === 1 ? 'is' : 'are'} applied and cannot be used with {reading.code}.
      </span>
      <div className="row">
        <button
          id={`${id}-replace`}
          type="button"
          className="btn secondary sm"
          aria-label={`Replace ${names} with ${what} in today's evidence`}
          disabled={disabled}
          onClick={() => actions.onReplace(rivals, reading.code, reading.strength, reason)}
        >
          Replace {names} with {what}
        </button>
        <button
          id={`${id}-keep`}
          type="button"
          className="btn secondary sm"
          aria-label={`Keep ${names} and set the ${reading.code} proposal aside`}
          onClick={() => actions.onKeep(reading.code)}
        >
          Keep {names}
        </button>
      </div>
    </div>
  );
}

/** What can be done with the strength a helper read: nothing is applied until the curator presses. */
export function HelperReadingBar(props: HelperReadingBarProps) {
  const { id, reading, reason, actions, disabled = false } = props;
  const { code, strength } = reading;
  const what = `${code} ${formatStrength(strength)}`;
  const applied = actions.appliedStrength(code);

  if (applied === strength) {
    return (
      <span className="row t-caption strong">
        <IconCheck size={14} />
        <span>{what} is applied</span>
      </span>
    );
  }
  const rivals = actions.rivalsFor(code);
  if (rivals.length > 0) {
    return actions.isKept(code) ? (
      <KeptRivals {...props} rivals={rivals} />
    ) : (
      <RivalChoice {...props} rivals={rivals} />
    );
  }
  const change = applied ? `Change ${code} to ${formatStrength(strength)}` : null;
  return (
    <div className="row">
      <button
        id={id}
        type="button"
        className="btn secondary sm"
        aria-label={`${change ?? `Apply ${what}`} ${change ? 'in' : 'to'} today's evidence`}
        disabled={disabled}
        onClick={() => actions.onApply(code, strength, reason)}
      >
        {change ?? `Apply ${what}`}
      </button>
    </div>
  );
}
