import { formatStrength, joinCodes } from '../../lib/criteria';
import type { EvidenceReading, Strength } from '../../reviewEngine';

interface HelperReadingBarProps {
  id: string;
  reading: EvidenceReading;
  reason: string;
  rivals: string[];
  kept: boolean;
  onApply: (code: string, strength: Strength, reason: string) => void;
  onReplace: (rivals: string[], code: string, strength: Strength, reason: string) => void;
  onKeep: (code: string) => void;
  onReconsider: (code: string) => void;
  primary?: boolean;
  disabled?: boolean;
}

export function HelperReadingBar({
  id,
  reading,
  reason,
  rivals,
  kept,
  onApply,
  onReplace,
  onKeep,
  onReconsider,
  primary = true,
  disabled = false,
}: HelperReadingBarProps) {
  const what = `${reading.code} ${formatStrength(reading.strength)}`;

  if (rivals.length === 0) {
    return (
      <button
        id={id}
        type="button"
        className={`btn sm ${primary ? 'primary' : 'secondary'}`}
        aria-label={`Apply ${what} to today's evidence`}
        disabled={disabled}
        onClick={() => onApply(reading.code, reading.strength, reason)}
      >
        Apply {what}
      </button>
    );
  }

  const names = joinCodes(rivals);
  if (kept) {
    return (
      <div className="row" style={{ flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <span className="t-caption">
          You kept {names}; {what} is not applied.
        </span>
        <button
          id={`${id}-reconsider`}
          type="button"
          className="btn quiet sm"
          aria-label={`Show the ${reading.code} proposal again`}
          onClick={() => onReconsider(reading.code)}
        >
          Reconsider
        </button>
      </div>
    );
  }

  const verb = rivals.length === 1 ? 'is' : 'are';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <span className="t-caption">
        {names} {verb} applied and cannot be used with {reading.code}.
      </span>
      <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <button
          id={`${id}-replace`}
          type="button"
          className={`btn sm ${primary ? 'primary' : 'secondary'}`}
          aria-label={`Replace ${names} with ${what} in today's evidence`}
          disabled={disabled}
          onClick={() => onReplace(rivals, reading.code, reading.strength, reason)}
        >
          Replace {names} with {what}
        </button>
        <button
          id={`${id}-keep`}
          type="button"
          className="btn secondary sm"
          aria-label={`Keep ${names} and set the ${reading.code} proposal aside`}
          onClick={() => onKeep(reading.code)}
        >
          Keep {names}
        </button>
      </div>
    </div>
  );
}
