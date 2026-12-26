import { useState } from 'react';

interface QueriedVariantFieldProps {
  value: string;
  /** The checked GRCh38 name of the case; empty when there is none. */
  confirmed: string;
  onChange: (next: string) => void;
}

export function QueriedVariantField({ value, confirmed, onChange }: QueriedVariantFieldProps) {
  const [open, setOpen] = useState(false);
  const mismatch = Boolean(confirmed && value.trim() && value.trim() !== confirmed);
  const showBox = open || !confirmed;

  return (
    <div className="stack">
      {confirmed ? (
        <div className="row">
          <span className="t-caption">Checked GRCh38 name</span>
          <span className="code-chip neutral">{confirmed}</span>
          <button
            id="btn-toggle-evidence-hgvs"
            type="button"
            className="btn quiet sm"
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            Look up another variant
          </button>
        </div>
      ) : null}
      {showBox ? (
        <div className="field-stack">
          <label htmlFor="evidence-hgvs-input" className="t-label">GRCh38 NC_ HGVS</label>
          <input
            id="evidence-hgvs-input"
            className="input t-code"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="NC_000019.10:g.38500636C>T"
            aria-label="GRCh38 NC_ genomic HGVS for gnomAD v4.1, EMBL-EBI ProtVar and Ensembl VEP"
          />
        </div>
      ) : null}
      {mismatch ? (
        <div className="notice warning" role="status">
          Queried HGVS differs from this case&apos;s confirmed GRCh38 allele ({confirmed}). Kept observations will be
          tagged with the queried HGVS.
        </div>
      ) : null}
    </div>
  );
}
