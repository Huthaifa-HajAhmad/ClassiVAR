import { describe, expect, it } from 'vitest';
import {
  isStepDone,
  nextStep,
  previousStep,
  STEPS,
  stepKicker,
  stepSummary,
  heldForGeneLink,
  type CaseStepFacts,
} from './steps';
import { REAL_RYR1_CASE } from '../test-fixtures/realCase';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';

const EMPTY_FACTS: CaseStepFacts = {
  variant: '',
  variantChecked: false,
  conditionName: null,
  gene: '',
  geneLinkDecided: false,
  observations: 0,
  reports: 0,
  reviewed: 0,
  deferred: 0,
  totalCriteria: 28,
  counted: 0,
  classSummary: 'No class yet',
};

describe('steps', () => {
  it('orders the five steps with next and previous links', () => {
    expect(STEPS.map((s) => s.id)).toEqual(['variant', 'condition', 'evidence', 'criteria', 'result']);
    expect(previousStep('variant')).toBeNull();
    expect(nextStep('variant')?.id).toBe('condition');
    expect(nextStep('result')).toBeNull();
    expect(stepKicker('evidence')).toBe('Step 3 of 5 · Evidence');
  });

  it('marks nothing done in an empty case and shows clear summaries', () => {
    expect(STEPS.every((s) => !isStepDone(s.id, EMPTY_FACTS))).toBe(true);
    expect(stepSummary('variant', EMPTY_FACTS)).toBe('Not entered');
    expect(stepSummary('condition', EMPTY_FACTS)).toBe('Not chosen');
    expect(stepSummary('evidence', EMPTY_FACTS)).toBe('Nothing kept yet');
    expect(stepSummary('criteria', EMPTY_FACTS)).toBe('0 of 28 reviewed · 0 counted');
    expect(stepSummary('result', EMPTY_FACTS)).toBe('No class yet');
  });

  it('requires decisions rather than data alone to mark steps done', () => {
    const dataOnly: CaseStepFacts = {
      ...EMPTY_FACTS,
      variant: '19-38500636-C-T',
      conditionName: 'RYR1-related myopathy',
      gene: 'RYR1',
      reports: 2,
    };
    expect(isStepDone('variant', dataOnly)).toBe(false);
    expect(stepSummary('variant', dataOnly)).toBe('Not checked yet');
    expect(isStepDone('condition', dataOnly)).toBe(false);
    expect(stepSummary('condition', dataOnly)).toBe('RYR1-related myopathy · RYR1 link undecided');
    expect(isStepDone('evidence', dataOnly)).toBe(false);
    expect(stepSummary('evidence', dataOnly)).toBe('2 lab reports');

    const decided: CaseStepFacts = {
      ...dataOnly,
      variantChecked: true,
      geneLinkDecided: true,
      observations: 1,
      reviewed: 28,
      counted: 5,
      classSummary: 'Pathogenic · +12',
    };
    expect(stepSummary('variant', decided)).toBe('19-38500636-C-T');
    expect(stepSummary('condition', decided)).toBe('RYR1-related myopathy · RYR1');
    expect(stepSummary('condition', { ...decided, gene: ' ' })).toBe('RYR1-related myopathy');
    expect(stepSummary('evidence', decided)).toBe('1 observation · 2 lab reports');
    expect(stepSummary('variant', { ...decided, variant: ' ' })).toBe('Not entered');
    expect(isStepDone('variant', decided)).toBe(true);
    expect(isStepDone('condition', decided)).toBe(true);
    expect(isStepDone('evidence', decided)).toBe(true);
    expect(isStepDone('criteria', decided)).toBe(true);
    expect(isStepDone('result', decided)).toBe(false);
  });

  it('keeps criteria open when any criterion is deferred', () => {
    const deferred: CaseStepFacts = {
      ...EMPTY_FACTS,
      reviewed: 28,
      deferred: 2,
      counted: 3,
    };
    expect(isStepDone('criteria', deferred)).toBe(false);
    expect(stepSummary('criteria', deferred)).toBe('28 of 28 reviewed, 2 deferred · 3 counted');
  });

  it('tells a VUS held for a doubtful gene link from other VUS results', () => {
    const doubtful = { ...REAL_RYR1_CASE, gene_decision: 'not_established' as const };
    const held = {
      status: 'UNVERIFIED rules',
      points: BUILTIN_CLASS_MIN_POINTS.likelyPathogenic,
      classification: 'Uncertain significance (VUS)',
      reasons: [],
      items: [],
      warnings: [],
      classMinPoints: BUILTIN_CLASS_MIN_POINTS,
    };
    expect(heldForGeneLink(doubtful, held)).toBe(true);
    expect(heldForGeneLink(REAL_RYR1_CASE, held)).toBe(false);
    expect(heldForGeneLink(doubtful, { ...held, points: held.points - 1 })).toBe(false);
    expect(heldForGeneLink(doubtful, { ...held, classification: null })).toBe(false);
  });
});
