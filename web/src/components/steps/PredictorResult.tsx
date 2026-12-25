import type { EvidenceReading, PredictorTable } from '../../generated/engine';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';

export function PredictorResult({
  tool,
  score,
  origin,
  reading,
  disabled,
  actions,
}: {
  tool: PredictorTable;
  score: number;
  /** Where the score was copied from. Empty when the curator typed it. */
  origin: string;
  reading: EvidenceReading | null;
  disabled: boolean;
  actions: HelperActions;
}) {
  if (!reading) {
    return (
      <span className="t-caption">
        Score {score} falls outside calibrated limits or between thresholds (no reading).
      </span>
    );
  }
  return (
    <HelperReadingBar
      id="btn-helper-predictor-apply"
      reading={reading}
      reason={`${tool.name} score ${score} (${tool.reference})${origin ? `. ${origin}` : ''}`}
      rivals={actions.rivalsFor(reading.code)}
      kept={actions.isKept(reading.code)}
      onApply={actions.onApply}
      onReplace={actions.onReplace}
      onKeep={actions.onKeep}
      onReconsider={actions.onReconsider}
      disabled={disabled}
    />
  );
}
