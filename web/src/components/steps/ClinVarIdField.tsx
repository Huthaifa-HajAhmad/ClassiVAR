interface ClinVarIdFieldProps {
  value: string;
  /** The ClinVar ID of the checked variant; empty when there is none. */
  checkedId: string;
  hasImportedRecords: boolean;
  onChange: (next: string) => void;
}

export function ClinVarIdField({ value, checkedId, hasImportedRecords, onChange }: ClinVarIdFieldProps) {
  const mismatch = Boolean(checkedId && value.trim() !== checkedId);
  return (
    <>
      <div className="field-stack">
        <label htmlFor="clinvar-id-input" className="t-label">ClinVar variation ID</label>
        <input
          id="clinvar-id-input"
          className="input t-code"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. 65979"
          aria-label="Numeric ClinVar variation ID"
        />
      </div>

      {mismatch ? (
        <div className="notice warning" role="note">
          <span>
            The ClinVar variation ID ({value.trim() || 'empty'}) differs from the checked
            variant&apos;s ClinVar ID ({checkedId}).
            {hasImportedRecords
              ? ' Earlier imported ClinVar records remain in the case for your review; remove any from a previous variant manually.'
              : ''}
          </span>
          <div className="row">
            <button
              id="btn-sync-clinvar-id"
              type="button"
              className="btn secondary sm"
              onClick={() => onChange(checkedId)}
            >
              Use checked variant ID ({checkedId})
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
