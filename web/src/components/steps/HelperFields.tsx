import type { InputHTMLAttributes } from 'react';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  onValue: (next: string) => void;
}

/** A label above its box, so that the boxes of a form grid end on one line. */
export function TextField({ label, value, onValue, ...input }: TextFieldProps) {
  return (
    <label className="field-stack">
      <span className="t-label">{label}</span>
      <input className="input" value={value} onChange={(e) => onValue(e.target.value)} {...input} />
    </label>
  );
}

/** Helper table numbers only choose a strength; they must not be read as class points. */
export function ScoreOriginCaption() {
  return (
    <p className="t-caption">
      This score comes from the guideline&apos;s own table. It sets the strength; the class points follow from the
      strength.
    </p>
  );
}
