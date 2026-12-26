import { readPredictor, type EvidenceReading, type HelperTables } from '../../reviewEngine';
import { parseOptionalNumber, readSafely } from './HelperValidation';

export type PredictorTool = HelperTables['predictors'][number];

export interface PredictorOutcome {
  score: number | null;
  reading: EvidenceReading | null;
  error: string | null;
}

const NOTHING: PredictorOutcome = { score: null, reading: null, error: null };

function boundsOf(tool: PredictorTool) {
  return tool.minScore !== null && tool.maxScore !== null ? { min: tool.minScore, max: tool.maxScore } : {};
}

export function readScore(tool: PredictorTool, text: string): PredictorOutcome {
  const parsed = parseOptionalNumber(text, 'Predictor score', { ...boundsOf(tool), example: '0.85' });
  if (!parsed.ok) return { ...NOTHING, error: parsed.error };
  const score = parsed.value;
  if (score === null) return NOTHING;
  const safe = readSafely(() => readPredictor(tool.id, score));
  return safe.ok ? { score, reading: safe.value, error: null } : { score, reading: null, error: safe.error };
}
