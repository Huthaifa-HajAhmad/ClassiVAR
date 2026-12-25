interface NumberFieldProps {
  id: string;
  label: string;
  /** Read aloud instead of the label when the label is short. */
  spokenLabel?: string;
  value: string;
  min?: string;
  step?: string;
  onChange: (text: string) => void;
}

export function NumberField({ id, label, spokenLabel, value, min, step, onChange }: NumberFieldProps) {
  return (
    <label className="t-caption" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      {label}
      <input
        id={id}
        className="input"
        type="number"
        min={min}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={spokenLabel ?? label}
      />
    </label>
  );
}
