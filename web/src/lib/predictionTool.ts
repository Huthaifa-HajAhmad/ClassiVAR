import type { CaseReview, PredictorTable } from '../generated/engine';
import type { LookupItem } from '../generated/lookup';
import { rulesBundle, type RulesBundle } from '../reviewEngine';
import { withReview } from './reviewAnswers';
import type { CaseFile } from './types';

/** The tool saved in the case, or null when none is chosen or the active rules have no limits for it. */
export function chosenTool(
  review: CaseReview | undefined,
  tools: readonly PredictorTable[],
): PredictorTable | null {
  return tools.find(({ id }) => id === review?.prediction_tool) ?? null;
}

/** The same, for a screen that may have no readable rules. */
export function chosenToolId(review: CaseReview | undefined, bundle: RulesBundle | null): string | null {
  return bundle ? chosenTool(review, bundle.helpers.predictors)?.id ?? null : null;
}

export function choosePredictionTool(file: CaseFile, toolId: string): CaseFile {
  return withReview(file, { prediction_tool: toolId });
}

/**
 * A score stays hidden until the curator chooses one tool: seeing all scores first invites
 * picking the tool that fits. Rules without prediction tools leave nothing to choose.
 */
export function isScoreHidden({ measure }: Pick<LookupItem, 'measure'>, toolId: string | null | undefined): boolean {
  return measure?.kind === 'score' && !toolId && rulesBundle().helpers.predictors.length > 0;
}
