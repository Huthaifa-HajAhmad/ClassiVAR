import { useMemo, useState } from 'react';
import type { Strength } from '../../engine';
import { readLocus, readNonSegregation, type HelperTables } from '../../reviewEngine';
import { TextField } from './HelperFields';
import { LocusReading, SegregationCounts } from './HelperLocusParts';
import { HelperReadingBar } from './HelperReadingBar';
import {
  firstError,
  HelperInputError,
  parseOptionalCount,
  parseOptionalNumber,
  readSafely,
} from './HelperValidation';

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

export function LocusHelperForm({
  tables,
  actions,
}: {
  tables: HelperTables;
  actions: HelperActions;
}) {
  const locus = tables.locusEvidence;
  const [yieldText, setYieldText] = useState('');
  const [variantsOnAllele, setVariantsOnAllele] = useState('1');
  const [pp1Allowed, setPp1Allowed] = useState(false);
  const [segCounts, setSegCounts] = useState<Record<string, string>>({});

  const outcome = useMemo(() => {
    if (!locus) return { result: null, error: null };
    const yieldParsed = parseOptionalNumber(yieldText, 'PP4 diagnostic yield', {
      min: 0,
      max: 100,
      example: '60',
    });
    const variantsParsed = parseOptionalCount(variantsOnAllele, 'Variants on allele', {
      min: 1,
      example: '1',
    });
    const segParsed = locus.segregation.map((kind) => ({
      kind_id: kind.id,
      parsed: parseOptionalCount(segCounts[kind.id] ?? '', kind.label, { example: '1' }),
    }));
    const err = firstError([yieldParsed, variantsParsed, ...segParsed.map((s) => s.parsed)]);
    if (err) return { result: null, error: err };
    const diagnosticYield = yieldParsed.ok ? yieldParsed.value : null;
    const variants = variantsParsed.ok ? (variantsParsed.value ?? 1) : 1;
    const segregationCounts = segParsed.map((s) => ({
      kind_id: s.kind_id,
      count: s.parsed.ok ? (s.parsed.value ?? 0) : 0,
    }));
    if (diagnosticYield === null && segregationCounts.every((s) => s.count === 0)) {
      return { result: null, error: null };
    }
    const safe = readSafely(() =>
      readLocus({
        diagnostic_yield: diagnosticYield,
        variants_on_allele: variants,
        segregation_counts: segregationCounts,
        pp1_allowed: pp1Allowed,
      }),
    );
    return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
  }, [locus, yieldText, variantsOnAllele, segCounts, pp1Allowed]);
  const { result, error } = outcome;

  if (!locus) return null;

  return (
    <div className="stack">
      <p className="t-caption">{locus.homogeneityText}</p>
      <div className="form-grid">
        <TextField
          id="helper-locus-yield"
          label="PP4 diagnostic yield (%)"
          type="number"
          step="any"
          min="0"
          max="100"
          value={yieldText}
          onValue={setYieldText}
          aria-label="PP4 diagnostic yield percent"
        />
        <TextField
          id="helper-locus-variants"
          label="Variants on allele"
          type="number"
          min="1"
          value={variantsOnAllele}
          onValue={setVariantsOnAllele}
          aria-label="Variants sharing one allele"
        />
      </div>
      <label className="row t-caption">
        <input
          id="helper-locus-pp1-allowed"
          type="checkbox"
          checked={pp1Allowed}
          onChange={(e) => setPp1Allowed(e.target.checked)}
        />
        More than one gene can cause this phenotype (allows PP1)
      </label>
      <SegregationCounts kinds={locus.segregation} counts={segCounts} onCounts={setSegCounts} />
      {error ? (
        <HelperInputError id="helper-locus-error" message={error} />
      ) : result ? (
        <LocusReading
          result={result}
          locus={locus}
          familyLeftOut={!pp1Allowed && Object.values(segCounts).some((text) => Number(text) > 0)}
          actions={actions}
        />
      ) : null}
    </div>
  );
}

export function NonSegregationHelperForm({
  tables,
  actions,
}: {
  tables: HelperTables;
  actions: HelperActions;
}) {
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
      {result ? (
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
      ) : null}
    </div>
  );
}
