import { IconFolderOpen, IconPlus, IconSearch } from '../Icons';

interface EmptyLabReportsProps {
  /** The checked allele has no ClinVar variation ID. */
  noClinvarId: boolean;
  onShowClinvar: () => void;
  onShowForm: () => void;
}

export function EmptyLabReports({ noClinvarId, onShowClinvar, onShowForm }: EmptyLabReportsProps) {
  return (
    <div className="empty-state">
      <IconFolderOpen size={18} />
      <span className="empty-state-title">
        {noClinvarId
          ? 'No ClinVar variation ID was reported for this allele'
          : 'No lab reports in this case yet'}
      </span>
      <span className="t-caption">
        Enter a ClinVar variation ID to browse structured SCV submissions, or add a prior lab report manually.
      </span>
      <div className="row" style={{ gap: '8px', justifyContent: 'center' }}>
        <button
          id="btn-show-clinvar-lookup"
          type="button"
          className="btn secondary sm"
          onClick={onShowClinvar}
        >
          <IconSearch size={14} />
          Look up ClinVar ID
        </button>
        <button
          id="btn-toggle-manual-lab"
          type="button"
          className="btn quiet sm"
          onClick={onShowForm}
        >
          <IconPlus size={14} />
          Add manual lab report
        </button>
      </div>
    </div>
  );
}
