import { useMemo, useState } from 'react';
import type { HelperTables } from '../../reviewEngine';
import { readControls, readOddspathText, type FunctionalFields } from './functionalReading';
import { TextField } from './HelperFields';
import { ControlsFields, RouteSwitch } from './HelperFunctionalFields';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';
import { HelperInputError } from './HelperValidation';

const NO_CONTROLS: FunctionalFields = { damaging: true, experimentalControls: true, pathogenic: '0', benign: '0' };

export function FunctionalHelperForm({ tables, actions }: { tables: HelperTables; actions: HelperActions }) {
  const [route, setRoute] = useState<'controls' | 'oddspath'>('controls');
  const [fields, setFields] = useState(NO_CONTROLS);
  const [oddspathText, setOddspathText] = useState('');
  const { reading, error } = useMemo(
    () => (route === 'controls' ? readControls(fields) : readOddspathText(oddspathText)),
    [route, fields, oddspathText],
  );

  if (!tables.functional) return null;

  const reason =
    route === 'controls'
      ? `Functional controls: ${fields.pathogenic} pathogenic / ${fields.benign} benign`
      : `Functional OddsPath: ${oddspathText}`;

  return (
    <div className="stack">
      <RouteSwitch route={route} onRoute={setRoute} />
      {route === 'controls' ? (
        <ControlsFields fields={fields} onChange={(patch) => setFields((prev) => ({ ...prev, ...patch }))} />
      ) : (
        <div className="form-grid">
          <TextField
            id="helper-oddspath"
            label="OddsPath value"
            type="number"
            step="any"
            value={oddspathText}
            onValue={setOddspathText}
            aria-label="OddsPath value"
          />
        </div>
      )}
      {error ? <HelperInputError id="helper-functional-error" message={error} /> : null}
      {reading ? (
        <HelperReadingBar id="btn-helper-functional-apply" reading={reading} reason={reason} actions={actions} />
      ) : null}
      {!reading && !error ? (
        <span className="t-caption">Enter assay data to check published PS3/BS3 strength.</span>
      ) : null}
    </div>
  );
}
