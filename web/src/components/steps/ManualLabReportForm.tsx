import { MAX_CONDITION_CHARS, MAX_LAB_CHARS, MAX_RECORDS, MAX_YEAR, MIN_YEAR } from '../../lib/caseHelpers';
import { CLASS_LABELS } from '../../lib/format';
import type { ClassKey } from '../../lib/types';

/** What the curator has typed so far. The parent keeps it, so closing the form loses nothing. */
export interface LabReportDraft {
  name: string;
  year: string;
  class: ClassKey | '';
  condition: string;
}

interface ManualLabReportFormProps {
  draft: LabReportDraft;
  atLimit: boolean;
  onChange: (patch: Partial<LabReportDraft>) => void;
  onSubmit: (event: React.FormEvent) => void;
}

export function ManualLabReportForm({ draft, atLimit, onChange, onSubmit }: ManualLabReportFormProps) {
  return (
    <form className="cv-card" onSubmit={onSubmit}>
      <span className="t-label">Add lab report for comparison</span>
      <div className="field-grid-2">
        <div className="field-stack">
          <label htmlFor="lab-name-input" className="t-label">Lab or panel</label>
          <input
            id="lab-name-input"
            className="input"
            value={draft.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="e.g. ClinGen Congenital Myopathies VCEP"
            aria-label="Lab or panel name"
            maxLength={MAX_LAB_CHARS}
          />
        </div>
        <div className="field-stack">
          <label htmlFor="lab-year-input" className="t-label">Year</label>
          <input
            id="lab-year-input"
            className="input t-figure"
            type="number"
            min={MIN_YEAR}
            max={MAX_YEAR}
            value={draft.year}
            onChange={(e) => onChange({ year: e.target.value })}
            aria-label="Report year"
          />
        </div>
        <div className="field-stack">
          <label htmlFor="lab-class-select" className="t-label">Reported class</label>
          <select
            id="lab-class-select"
            className="select"
            value={draft.class}
            onChange={(e) => onChange({ class: e.target.value as ClassKey | '' })}
            aria-label="Reported classification"
          >
            <option value="">Not stated</option>
            {(Object.keys(CLASS_LABELS) as ClassKey[]).map((key) => (
              <option key={key} value={key}>{CLASS_LABELS[key]}</option>
            ))}
          </select>
        </div>
        <div className="field-stack">
          <label htmlFor="lab-condition-input" className="t-label">Condition (optional)</label>
          <input
            id="lab-condition-input"
            className="input"
            value={draft.condition}
            onChange={(e) => onChange({ condition: e.target.value })}
            placeholder="Condition named by the lab"
            aria-label="Lab report condition"
            maxLength={MAX_CONDITION_CHARS}
          />
        </div>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button id="btn-add-record" type="submit" className="btn secondary sm" disabled={atLimit}>
          {atLimit ? `Limit reached (${MAX_RECORDS})` : 'Add report'}
        </button>
      </div>
    </form>
  );
}
