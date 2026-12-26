import type { FunctionalFields } from './functionalReading';
import { TextField } from './HelperFields';

export function RouteSwitch({
  route,
  onRoute,
}: {
  route: 'controls' | 'oddspath';
  onRoute: (next: 'controls' | 'oddspath') => void;
}) {
  return (
    <div className="seg" role="group" aria-label="Functional evidence route">
      <button id="btn-func-controls" type="button" aria-pressed={route === 'controls'} onClick={() => onRoute('controls')}>
        Validation controls
      </button>
      <button id="btn-func-oddspath" type="button" aria-pressed={route === 'oddspath'} onClick={() => onRoute('oddspath')}>
        OddsPath
      </button>
    </div>
  );
}

export function ControlsFields({
  fields,
  onChange,
}: {
  fields: FunctionalFields;
  onChange: (patch: Partial<FunctionalFields>) => void;
}) {
  return (
    <div className="stack">
      <label className="row t-caption">
        <input
          type="checkbox"
          checked={fields.experimentalControls}
          onChange={(e) => onChange({ experimentalControls: e.target.checked })}
        />
        Includes wild-type/null experimental controls and replicates
      </label>
      <div className="form-grid">
        <label className="field-stack">
          <span className="t-label">Assay result</span>
          <select
            className="select"
            value={fields.damaging ? 'damaging' : 'normal'}
            onChange={(e) => onChange({ damaging: e.target.value === 'damaging' })}
            aria-label="Assay result direction"
          >
            <option value="damaging">Damaging (PS3)</option>
            <option value="normal">No damage (BS3)</option>
          </select>
        </label>
        <TextField
          label="Pathogenic variants used as controls"
          type="number"
          min="0"
          value={fields.pathogenic}
          onValue={(pathogenic) => onChange({ pathogenic })}
          aria-label="Pathogenic validation controls"
        />
        <TextField
          label="Benign variants used as controls"
          type="number"
          min="0"
          value={fields.benign}
          onValue={(benign) => onChange({ benign })}
          aria-label="Benign validation controls"
        />
      </div>
    </div>
  );
}
