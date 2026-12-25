import type { CaseReview } from '../generated/engine';
import type { CaseFile } from './types';

/** The case with some review answers changed. Every other saved answer is kept. */
export function withReview(file: CaseFile, patch: Partial<CaseReview>): CaseFile & { review: CaseReview } {
  const review: CaseReview = { decisions: {}, facts: {}, ...file.review, ...patch };
  if (review.observations?.length === 0) delete review.observations;
  return { ...file, review };
}

/** False when nothing was answered, so the saved file leaves the review out. */
export function hasReviewAnswers({ decisions, facts, observations, prediction_tool }: CaseReview): boolean {
  return (
    Object.keys(decisions).length + Object.keys(facts).length > 0 || Boolean(observations?.length || prediction_tool)
  );
}
