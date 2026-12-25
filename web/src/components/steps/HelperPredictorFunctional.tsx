import { useMemo, useState } from 'react';
import {
  readFunctionalControls,
  readOddspath,
  readPredictor,
  type HelperTables,
} from '../../reviewEngine';
import type { CachedFinding } from '../../lib/prefetch';
import { originWhileUnchanged } from '../../lib/worksheetValues';
import { FoundScoreValues } from './FoundValues';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';
import {
  firstError,
  HelperInputError,
  parseOptionalCount,
  parseOptionalNumber,
  readSafely,
} from './HelperValidation';
import { NumberField } from './NumberField';
import { PredictorResult } from './PredictorResult';

export function PredictorHelperForm({
  tables,
  found,
  actions,
}: {
  tables: HelperTables;
  found: readonly CachedFinding[];
  actions: HelperActions;
}) {
  const [toolId, setToolId] = useState(tables.predictors[0]?.id ?? '');
  const [scoreText, setScoreText] = useState('');
  const [copied, setCopied] = useState<{ toolId: string; score: string; origin: string } | null>(null);
  const [eligibleConfirmed, setEligibleConfirmed] = useState(false);

  const tool = tables.predictors.find((p) => p.id === toolId) ?? null;
  const outcome = useMemo(() => {
    if (!tool) return { score: null, reading: null, error: null };
    const bounds =
      tool.minScore !== null && tool.maxScore !== null
        ? { min: tool.minScore, max: tool.maxScore }
        : {};
    const parsed = parseOptionalNumber(scoreText, 'Predictor score', {
      ...bounds,
      example: '0.85',
    });
    if (!parsed.ok) return { score: null, reading: null, error: parsed.error };
    if (parsed.value === null) return { score: null, reading: null, error: null };
    const safe = readSafely(() => readPredictor(tool.id, parsed.value!));
    return safe.ok
      ? { score: parsed.value, reading: safe.value, error: null }
      : { score: parsed.value, reading: null, error: safe.error };
  }, [tool, scoreText]);
  const { score, reading, error } = outcome;

  if (tables.predictors.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <label className="t-caption" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          Prediction tool
          <select
            id="helper-predictor-tool"
            className="select"
            value={toolId}
            onChange={(e) => {
              setToolId(e.target.value);
              setEligibleConfirmed(false);
              setScoreText('');
            }}
            aria-label="Prediction tool"
          >
            {tables.predictors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <NumberField
          id="helper-predictor-score"
          label="Score"
          spokenLabel="Predictor score"
          step="any"
          value={scoreText}
          onChange={setScoreText}
        />
      </div>
      <FoundScoreValues
        findings={found}
        toolId={toolId}
        onUse={(score, origin) => {
          setScoreText(score);
          setCopied({ toolId, score, origin });
        }}
      />
      {tool?.note ? <p className="t-caption">{tool.note}</p> : null}
      {tool?.eligibility ? (
        <label className="row t-caption" style={{ gap: '6px', alignItems: 'center' }}>
          <input
            id="helper-predictor-eligibility"
            type="checkbox"
            checked={eligibleConfirmed}
            onChange={(e) => setEligibleConfirmed(e.target.checked)}
          />
          Confirm: {tool.eligibility}
        </label>
      ) : null}
      {error ? (
        <HelperInputError id="helper-predictor-error" message={error} />
      ) : tool && score !== null ? (
        <PredictorResult
          tool={tool}
          score={score}
          origin={originWhileUnchanged(copied, { toolId, score: scoreText })}
          reading={reading}
          disabled={Boolean(tool.eligibility) && !eligibleConfirmed}
          actions={actions}
        />
      ) : null}
    </div>
  );
}

export function FunctionalHelperForm({
  tables,
  actions,
}: {
  tables: HelperTables;
  actions: HelperActions;
}) {
  const [route, setRoute] = useState<'controls' | 'oddspath'>('controls');
  const [damaging, setDamaging] = useState(true);
  const [expControls, setExpControls] = useState(true);
  const [pathControls, setPathControls] = useState('0');
  const [benControls, setBenControls] = useState('0');
  const [oddspathText, setOddspathText] = useState('');

  const outcome = useMemo(() => {
    if (!tables.functional) return { reading: null, error: null };
    if (route === 'controls') {
      const pParsed = parseOptionalCount(pathControls, 'Pathogenic validation controls', {
        example: '6',
      });
      const bParsed = parseOptionalCount(benControls, 'Benign validation controls', {
        example: '5',
      });
      const err = firstError([pParsed, bParsed]);
      if (err) return { reading: null, error: err };
      const p = pParsed.ok ? (pParsed.value ?? 0) : 0;
      const b = bParsed.ok ? (bParsed.value ?? 0) : 0;
      if (p === 0 && b === 0) return { reading: null, error: null };
      const safe = readSafely(() => readFunctionalControls(damaging, expControls, p, b));
      return safe.ok ? { reading: safe.value, error: null } : { reading: null, error: safe.error };
    }
    const parsed = parseOptionalNumber(oddspathText, 'OddsPath', { min: 0, example: '5.2' });
    if (!parsed.ok) return { reading: null, error: parsed.error };
    if (parsed.value === null) return { reading: null, error: null };
    const safe = readSafely(() => readOddspath(parsed.value!));
    return safe.ok ? { reading: safe.value, error: null } : { reading: null, error: safe.error };
  }, [tables.functional, route, damaging, expControls, pathControls, benControls, oddspathText]);
  const { reading, error } = outcome;

  if (!tables.functional) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="seg" role="group" aria-label="Functional evidence route">
        <button
          id="btn-func-controls"
          type="button"
          aria-pressed={route === 'controls'}
          onClick={() => setRoute('controls')}
        >
          Validation controls
        </button>
        <button
          id="btn-func-oddspath"
          type="button"
          aria-pressed={route === 'oddspath'}
          onClick={() => setRoute('oddspath')}
        >
          OddsPath
        </button>
      </div>
      {route === 'controls' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label className="row t-caption" style={{ gap: '6px', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={expControls}
              onChange={(e) => setExpControls(e.target.checked)}
            />
            Includes wild-type/null experimental controls and replicates
          </label>
          <div className="row" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <select
              className="select"
              value={damaging ? 'damaging' : 'normal'}
              onChange={(e) => setDamaging(e.target.value === 'damaging')}
              aria-label="Assay result direction"
            >
              <option value="damaging">Damaging (PS3)</option>
              <option value="normal">No damage (BS3)</option>
            </select>
            <input
              className="input"
              style={{ width: '90px' }}
              type="number"
              min="0"
              value={pathControls}
              onChange={(e) => setPathControls(e.target.value)}
              aria-label="Pathogenic validation controls"
              placeholder="Path. ctrl"
            />
            <input
              className="input"
              style={{ width: '90px' }}
              type="number"
              min="0"
              value={benControls}
              onChange={(e) => setBenControls(e.target.value)}
              aria-label="Benign validation controls"
              placeholder="Ben. ctrl"
            />
          </div>
        </div>
      ) : (
        <input
          id="helper-oddspath"
          className="input"
          type="number"
          step="any"
          value={oddspathText}
          onChange={(e) => setOddspathText(e.target.value)}
          placeholder="OddsPath value"
          aria-label="OddsPath value"
        />
      )}
      {error ? (
        <HelperInputError id="helper-functional-error" message={error} />
      ) : reading ? (
        <HelperReadingBar
          id="btn-helper-functional-apply"
          reading={reading}
          reason={
            route === 'controls'
              ? `Functional controls: ${pathControls} pathogenic / ${benControls} benign`
              : `Functional OddsPath: ${oddspathText}`
          }
          rivals={actions.rivalsFor(reading.code)}
          kept={actions.isKept(reading.code)}
          onApply={actions.onApply}
          onReplace={actions.onReplace}
          onKeep={actions.onKeep}
          onReconsider={actions.onReconsider}
        />
      ) : (
        <span className="t-caption">Enter assay data to check published PS3/BS3 strength.</span>
      )}
    </div>
  );
}
