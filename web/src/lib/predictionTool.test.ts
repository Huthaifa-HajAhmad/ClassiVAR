import { describe, expect, it } from 'vitest';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { addObservation, normalizeCaseForSave, removeObservation, removeRecord } from './caseHelpers';
import { applyCriterionToCase, replaceWithReading, setFactAnswer, setReviewDecision } from './criteria';
import { choosePredictionTool } from './predictionTool';
import type { CaseFile } from './types';

const observation = {
  source: 'gnomAD v4.1',
  finding: 'Seen once',
  reason: '',
  origin: 'documented' as const,
  verified: false,
  codes: [],
  report: null,
};

describe('the saved prediction tool', () => {
  const file = choosePredictionTool({ ...REAL_RYR1_CASE, review: { decisions: {}, facts: {} } }, 'revel');

  it('survives every other change of the review answers', () => {
    const changes: ((current: CaseFile) => CaseFile)[] = [
      (f) => addObservation(f, observation),
      (f) => removeObservation(f, 0),
      (f) => removeRecord(f, 0),
      (f) => setFactAnswer(f, 'consequence', 'missense'),
      (f) => setReviewDecision(f, 'BS1', 'deferred'),
      (f) => applyCriterionToCase(f, { code: 'PM2', strength: 'supporting' }),
      (f) => replaceWithReading(f, ['PM2'], { code: 'PP3', strength: 'moderate' }),
    ];
    changes.reduce((current, change) => {
      const next = change(current);
      expect(next.review?.prediction_tool).toBe('revel');
      return next;
    }, file);
  });

  it('is written to the file, also when it is the only review answer', () => {
    expect(normalizeCaseForSave(file).review).toEqual({ decisions: {}, facts: {}, prediction_tool: 'revel' });
  });
});
