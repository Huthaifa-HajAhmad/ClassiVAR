import { useMemo, useState } from 'react';
import type { Strength } from '../../engine';
import { readNonSegregation, type HelperTables, type NonSegregationReading } from '../../reviewEngine';
import { TextField } from './HelperFields';
import { LocusReading, SegregationCounts } from './HelperLocusParts';
import { HelperReadingBar } from './HelperReadingBar';
import { HelperInputError } from './HelperValidation';
import { EMPTY_LOCUS, readLocusFields, type LocusFields } from './locusReading';

export interface HelperActions {
  rivalsFor: (code: string) => string[];
  isKept: (code: string) => boolean;
  appliedStrength: (code: string) => Strength | undefined;
  onApply: (code: string, strength: Strength, reason: string) => void;
  onReplace: (rivals: string[], code: string, strength: Strength, reason: string) => void;
  onKeep: (code: string) => void;
  onReconsider: (code: string) => void;
  onChooseTool: (toolId: string) => void;
}

interface HelperFormProps {
  tables: HelperTables;
  actions: HelperActions;
}

function YieldAndVariants({ fields, onChange }: { fields: LocusFields; onChange: (patch: Partial<LocusFields>) => void }) {
  return (
    <div className="form-grid">
      <TextField
        id="helper-locus-yield"
        label="PP4 diagnostic yield (%)"
        type="number"
        step="any"
        min="0"
        max="100"
        value={fields.yieldText}
        onValue={(yieldText) => onChange({ yieldText })}
        aria-label="PP4 diagnostic yield percent"
      />
      <TextField
        id="helper-locus-variants"
        label="Variants on allele"
        type="number"
        min="1"
        value={fields.variantsOnAllele}
        onValue={(variantsOnAllele) => onChange({ variantsOnAllele })}
        aria-label="Variants sharing one allele"
      />
    </div>
  );
}

export function LocusHelperForm({ tables, actions }: HelperFormProps) {
  const locus = tables.locusEvidence;
  const [fields, setFields] = useState(EMPTY_LOCUS);
  const change = (patch: Partial<LocusFields>) => setFields((prev) => ({ ...prev, ...patch }));
  const { result, error } = useMemo(() => readLocusFields(locus, fields), [locus, fields]);
  const { pp1Allowed, families } = fields;

  if (!locus) return null;

  return (
    <div className="stack">
      <p className="t-caption">{locus.homogeneityText}</p>
      <YieldAndVariants fields={fields} onChange={change} />
      <label className="row t-caption">
        <input
          id="helper-locus-pp1-allowed"
          type="checkbox"
          checked={pp1Allowed}
          onChange={(e) => change({ pp1Allowed: e.target.checked })}
        />
        More than one gene can cause this phenotype (allows PP1)
      </label>
      <SegregationCounts
        kinds={locus.segregation}
        counts={families}
        onCounts={(update) => setFields((prev) => ({ ...prev, families: update(prev.families) }))}
      />
      {error ? <HelperInputError id="helper-locus-error" message={error} /> : null}
      {result ? (
        <LocusReading
          result={result}
          locus={locus}
          familyLeftOut={!pp1Allowed && Object.values(families).some((text) => Number(text) > 0)}
          actions={actions}
        />
      ) : null}
    </div>
  );
}

function NonSegregationResult({ result, actions }: { result: NonSegregationReading; actions: HelperActions }) {
  return (
    <>
      <p className="t-caption">{result.text}</p>
      {result.reading ? (
        <HelperReadingBar
          id="btn-helper-bs4-apply"
          reading={result.reading}
          reason={`BS4 situation: ${result.situationId}`}
          actions={actions}
        />
      ) : (
        <span className="t-caption">BS4 does not apply in this situation.</span>
      )}
    </>
  );
}

export function NonSegregationHelperForm({ tables, actions }: HelperFormProps) {
  const bs4 = tables.nonSegregation;
  const [situationId, setSituationId] = useState('');
  const result = useMemo(
    () => (bs4 && situationId ? readNonSegregation(situationId) : null),
    [bs4, situationId],
  );
  if (!bs4) return null;

  return (
    <div className="stack">
      <label htmlFor="helper-bs4-situation" className="t-label">
        BS4 non-segregation situation
      </label>
      <select
        id="helper-bs4-situation"
        className="select"
        value={situationId}
        onChange={(e) => setSituationId(e.target.value)}
        aria-label="BS4 non-segregation situation"
      >
        <option value="">Choose situation…</option>
        {bs4.situations.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      {result ? <NonSegregationResult result={result} actions={actions} /> : null}
    </div>
  );
}
