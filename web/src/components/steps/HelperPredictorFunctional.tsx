import { useMemo, useState } from 'react';
import {
  readFunctionalControls,
  readOddspath,
  readPredictor,
  type HelperTables,
} from '../../reviewEngine';
import type { CaseReview, PredictorTable } from '../../generated/engine';
import type { CachedFinding } from '../../lib/prefetch';
import { chosenTool } from '../../lib/predictionTool';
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
import { PredictionToolChoice } from './PredictionToolChoice';
import { PredictorResult } from './PredictorResult';

/** The tool comes first. Its score box appears after the choice, and starts empty for each tool. */
export function PredictorHelperForm({
  tables,
  review,
  found,
  actions,
}: {
  tables: HelperTables;
  review: CaseReview | undefined;
  found: readonly CachedFinding[];
  actions: HelperActions;
}) {
  const tool = chosenTool(review, tables.predictors);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <PredictionToolChoice tools={tables.predictors} review={review} onChoose={actions.onChooseTool} />
      {tool ? <PredictorScoreForm key={tool.id} tool={tool} found={found} actions={actions} /> : null}
    </div>
  );
}

function readScore(tool: PredictorTable, text: string) {
  const { minScore: min, maxScore: max } = tool;
  const bounds = min !== null && max !== null ? { min, max } : {};
  const parsed = parseOptionalNumber(text, 'Predictor score', { ...bounds, example: '0.85' });
  if (!parsed.ok) return { score: null, reading: null, error: parsed.error };
  const score = parsed.value;
  if (score === null) return { score, reading: null, error: null };
  const safe = readSafely(() => readPredictor(tool.id, score));
  return safe.ok ? { score, reading: safe.value, error: null } : { score, reading: null, error: safe.error };
}

function PredictorScoreForm({
  tool,
  found,
  actions,
}: {
  tool: PredictorTable;
  found: readonly CachedFinding[];
  actions: HelperActions;
}) {
  const [scoreText, setScoreText] = useState('');
  const [copied, setCopied] = useState<{ score: string; origin: string } | null>(null);
  const [eligible, setEligible] = useState(false);
  const { score, reading, error } = useMemo(() => readScore(tool, scoreText), [tool, scoreText]);

  return (
    <>
      <NumberField
        id="helper-predictor-score"
        label="Score"
        spokenLabel="Predictor score"
        step="any"
        value={scoreText}
        onChange={setScoreText}
      />
      <FoundScoreValues
        findings={found}
        toolId={tool.id}
        onUse={(value, origin) => {
          setScoreText(value);
          setCopied({ score: value, origin });
        }}
      />
      {tool.note ? <p className="t-caption">{tool.note}</p> : null}
      {tool.eligibility ? <EligibilityBox text={tool.eligibility} checked={eligible} onChange={setEligible} /> : null}
      {error ? <HelperInputError id="helper-predictor-error" message={error} /> : null}
      {!error && score !== null ? (
        <PredictorResult
          tool={tool}
          score={score}
          origin={originWhileUnchanged(copied, { score: scoreText })}
          reading={reading}
          disabled={Boolean(tool.eligibility) && !eligible}
          actions={actions}
        />
      ) : null}
    </>
  );
}

function EligibilityBox({ text, checked, onChange }: { text: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="row t-caption" style={{ gap: '6px', alignItems: 'center' }}>
      <input
        id="helper-predictor-eligibility"
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      Confirm: {text}
    </label>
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
