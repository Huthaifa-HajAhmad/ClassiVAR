import { useMemo, useState } from 'react';
import type { CaseReview } from '../../generated/engine';
import type { CachedFinding } from '../../lib/prefetch';
import { chosenTool } from '../../lib/predictionTool';
import { originWhileUnchanged } from '../../lib/worksheetValues';
import type { HelperTables } from '../../reviewEngine';
import { FoundScoreValues } from './FoundValues';
import { TextField } from './HelperFields';
import type { HelperActions } from './HelperLocusForms';
import { HelperInputError } from './HelperValidation';
import { PredictionToolChoice } from './PredictionToolChoice';
import { PredictorResult } from './PredictorResult';
import { readScore, type PredictorTool } from './predictorReading';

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
    <div className="stack">
      <PredictionToolChoice tools={tables.predictors} review={review} onChoose={actions.onChooseTool} />
      {tool ? <PredictorScoreForm key={tool.id} tool={tool} found={found} actions={actions} /> : null}
    </div>
  );
}

interface PredictorScoreFormProps {
  tool: PredictorTool;
  found: readonly CachedFinding[];
  actions: HelperActions;
}

function PredictorScoreForm({ tool, found, actions }: PredictorScoreFormProps) {
  const [scoreText, setScoreText] = useState('');
  const [copied, setCopied] = useState<{ score: string; origin: string } | null>(null);
  const [eligible, setEligible] = useState(false);
  const { score, reading, error } = useMemo(() => readScore(tool, scoreText), [tool, scoreText]);

  return (
    <>
      <div className="form-grid">
        <TextField
          id="helper-predictor-score"
          label="Score"
          type="number"
          step="any"
          value={scoreText}
          onValue={setScoreText}
          aria-label="Predictor score"
        />
      </div>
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
    <label className="row t-caption">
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
