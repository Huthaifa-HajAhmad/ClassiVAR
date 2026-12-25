import { useMemo, useState } from 'react';
import type { Strength } from '../../engine';
import type { LocusReading, LocusTable } from '../../generated/engine';
import { readLocus, readNonSegregation, type HelperTables } from '../../reviewEngine';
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
  onApply: (code: string, strength: Strength, reason: string) => void;
  onReplace: (rivals: string[], code: string, strength: Strength, reason: string) => void;
  onKeep: (code: string) => void;
  onReconsider: (code: string) => void;
  onChooseTool: (toolId: string) => void;
}

function LocusSummary({
  result,
  locus,
  familyLeftOut,
}: {
  result: LocusReading;
  locus: LocusTable;
  familyLeftOut: boolean;
}) {
  return (
    <>
      <span className="t-caption">
        PP1 {result.pp1Points} pts + PP4 {result.pp4Points} pts = {result.total} pts
        {result.capped ? ` (capped from ${result.sum} at ${locus.capPoints})` : ''}
      </span>
      {familyLeftOut ? (
        <span className="t-caption">
          PP1 is not counted. Tick the box above only if more than one gene can cause this phenotype.
        </span>
      ) : null}
      {result.belowTextMinimum ? (
        <span className="t-caption">
          Yield is below the paper text minimum ({locus.yieldTextMinimum}%).
        </span>
      ) : null}
    </>
  );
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <p className="t-caption">{locus.homogeneityText}</p>
      <div className="row" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <label className="t-caption" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          PP4 diagnostic yield (%)
          <input
            id="helper-locus-yield"
            className="input"
            type="number"
            step="any"
            min="0"
            max="100"
            value={yieldText}
            onChange={(e) => setYieldText(e.target.value)}
            aria-label="PP4 diagnostic yield percent"
          />
        </label>
        <label className="t-caption" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          Variants on allele
          <input
            id="helper-locus-variants"
            className="input"
            type="number"
            min="1"
            value={variantsOnAllele}
            onChange={(e) => setVariantsOnAllele(e.target.value)}
            aria-label="Variants sharing one allele"
          />
        </label>
      </div>
      <label className="row t-caption" style={{ gap: '6px', alignItems: 'center' }}>
        <input
          id="helper-locus-pp1-allowed"
          type="checkbox"
          checked={pp1Allowed}
          onChange={(e) => setPp1Allowed(e.target.checked)}
        />
        More than one gene can cause this phenotype (allows PP1)
      </label>
      {locus.segregation.map((kind) => (
        <div key={kind.id} className="row" style={{ justifyContent: 'space-between', gap: '8px' }}>
          <label htmlFor={`helper-seg-${kind.id}`} className="t-caption">
            {kind.label} ({kind.pointsEach} pts each)
          </label>
          <input
            id={`helper-seg-${kind.id}`}
            className="input"
            style={{ width: '72px' }}
            type="number"
            min="0"
            value={segCounts[kind.id] ?? ''}
            onChange={(e) => setSegCounts((prev) => ({ ...prev, [kind.id]: e.target.value }))}
            aria-label={`Count for ${kind.label}`}
          />
        </div>
      ))}
      {error ? (
        <HelperInputError id="helper-locus-error" message={error} />
      ) : result ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <LocusSummary
            result={result}
            locus={locus}
            familyLeftOut={!pp1Allowed && Object.values(segCounts).some((text) => Number(text) > 0)}
          />
          {result.choices.length === 0 ? (
            <span className="t-caption">Points do not reach a published strength band.</span>
          ) : (
            result.choices.map((choice, idx) => (
              <div key={idx} className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
                {choice.pp1 ? (
                  <HelperReadingBar
                    id={`btn-helper-locus-pp1-${idx}`}
                    reading={choice.pp1}
                    reason={`Locus helper: ${result.total} combined pts`}
                    rivals={actions.rivalsFor(choice.pp1.code)}
                    kept={actions.isKept(choice.pp1.code)}
                    onApply={actions.onApply}
                    onReplace={actions.onReplace}
                    onKeep={actions.onKeep}
                    onReconsider={actions.onReconsider}
                    primary={false}
                  />
                ) : null}
                {choice.pp4 ? (
                  <HelperReadingBar
                    id={`btn-helper-locus-pp4-${idx}`}
                    reading={choice.pp4}
                    reason={`Locus helper: ${result.total} combined pts`}
                    rivals={actions.rivalsFor(choice.pp4.code)}
                    kept={actions.isKept(choice.pp4.code)}
                    onApply={actions.onApply}
                    onReplace={actions.onReplace}
                    onKeep={actions.onKeep}
                    onReconsider={actions.onReconsider}
                    primary={false}
                  />
                ) : null}
              </div>
            ))
          )}
        </div>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
              rivals={actions.rivalsFor(result.reading.code)}
              kept={actions.isKept(result.reading.code)}
              onApply={actions.onApply}
              onReplace={actions.onReplace}
              onKeep={actions.onKeep}
              onReconsider={actions.onReconsider}
            />
          ) : (
            <span className="t-caption">BS4 does not apply in this situation.</span>
          )}
        </>
      ) : null}
    </div>
  );
}
