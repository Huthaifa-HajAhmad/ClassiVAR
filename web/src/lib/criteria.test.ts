import { describe, expect, it } from 'vitest';
import {
  applyCriterionToCase,
  buildApplied,
  criterionDirection,
  criterionReviewCounts,
  dropSettledKeeps,
  formatProgressWords,
  formatStrength,
  groupCriteria,
  joinCodes,
  removeCriterionFromCase,
  replaceWithReading,
  setFactAnswer,
  setReviewDecision,
  strengthPoints,
} from './criteria';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from '../test-fixtures/realCase';
import type { CaseFile } from './types';

describe('criteria helpers', () => {
  it('identifies directions, labels and signed strengths', () => {
    expect(criterionDirection('PVS1')).toBe('pathogenic');
    expect(criterionDirection('PM2')).toBe('pathogenic');
    expect(criterionDirection('BA1')).toBe('benign');
    expect(criterionDirection('BS1')).toBe('benign');
    expect(formatStrength('very_strong')).toBe('Very strong');
    expect(formatStrength('stand_alone')).toBe('Stand-alone');
    expect(strengthPoints('PS4', 'strong')).toBe(4);
    expect(strengthPoints('BS1', 'strong')).toBe(-4);
  });

  it('requires gene-level and guide answers for PVS1', () => {
    const pvs1 = SAMPLE_CRITERIA.find((c) => c.code === 'PVS1')!;
    expect(() => buildApplied(pvs1, { strength: 'very_strong' })).toThrow(/gene-level/i);
    expect(() =>
      buildApplied(pvs1, { strength: 'very_strong', geneLevel: 'lof_established' }),
    ).toThrow(/guide situation/i);

    const applied = buildApplied(pvs1, {
      strength: 'strong',
      geneLevel: 'lof_established',
      situation: 'skipping_inframe_gt10',
      reason: ' Exon 5 skipping affects >10% ',
    });
    expect(applied).toEqual({
      code: 'PVS1',
      strength: 'strong',
      gene_level: 'lof_established',
      situation: 'skipping_inframe_gt10',
      reason: 'Exon 5 skipping affects >10%',
    });
  });

  it('never leaves an empty reason string', () => {
    const pm2 = SAMPLE_CRITERIA.find((c) => c.code === 'PM2')!;
    const applied = buildApplied(pm2, { strength: 'supporting', reason: '   ' });
    expect('reason' in applied).toBe(false);
  });

  it('clears prior decision on apply and removes applied evidence on defer', () => {
    let file: CaseFile = { ...REAL_RYR1_CASE, today: [], review: { decisions: {}, facts: {} } };
    file = setReviewDecision(file, 'PM2', 'deferred');
    expect(file.review?.decisions.PM2).toBe('deferred');
    expect(file.today).toHaveLength(0);

    file = applyCriterionToCase(file, { code: 'PM2', strength: 'supporting' });
    expect(file.review?.decisions.PM2).toBeUndefined();
    expect(file.today).toHaveLength(1);

    file = setReviewDecision(file, 'PM2', 'does_not_apply');
    expect(file.today).toHaveLength(0);
    expect(file.review?.decisions.PM2).toBe('does_not_apply');

    file = applyCriterionToCase(file, { code: 'PP3', strength: 'supporting' });
    file = removeCriterionFromCase(file, 'PP3');
    expect(file.today).toHaveLength(0);
  });

  it('groups criteria in guided order and counts review progress accurately', () => {
    const grouped = groupCriteria(SAMPLE_CRITERIA);
    expect(grouped[0]!.group.id).toBe('population');
    expect(grouped[0]!.items.map((c) => c.code)).toEqual(['BA1', 'BS1', 'PM2']);

    const file = setReviewDecision(
      { ...REAL_RYR1_CASE, today: [{ code: 'PM2', strength: 'supporting' }], review: { decisions: {}, facts: {} } },
      'BA1',
      'deferred',
    );
    const counts = criterionReviewCounts(file, SAMPLE_CRITERIA);
    expect(counts.appliedCount).toBe(1);
    expect(counts.deferred).toBe(1);
    expect(counts.reviewed).toBe(2);
    expect(counts.total).toBe(8);
  });

  it('excludes discouraged reference-only criteria from review counts and total', () => {
    const withDiscouraged = [
      ...SAMPLE_CRITERIA.filter((c) => c.code !== 'PP5' && c.code !== 'BP6'),
      {
        code: 'PP5',
        title: 'Reputable source',
        description: 'Reference only',
        strengths: ['supporting'],
        defaultStrength: 'supporting',
        discouraged: true,
        guides: [],
        geneLevels: [],
      },
      {
        code: 'BP6',
        title: 'Reputable source benign',
        description: 'Reference only',
        strengths: ['supporting'],
        defaultStrength: 'supporting',
        discouraged: true,
        guides: [],
        geneLevels: [],
      },
    ];
    const file = setReviewDecision(
      { ...REAL_RYR1_CASE, today: [{ code: 'PP5', strength: 'supporting' }], review: { decisions: {}, facts: {} } },
      'BP6',
      'does_not_apply',
    );
    const counts = criterionReviewCounts(file, withDiscouraged);
    expect(counts.total).toBe(8);
    expect(counts.reviewed).toBe(0);
    expect(counts.appliedCount).toBe(0);
  });

  it('sets and clears facts without counting evidence or losing decisions', () => {
    let file: CaseFile = {
      ...REAL_RYR1_CASE,
      today: [],
      review: { decisions: { BA1: 'deferred' }, facts: {} },
    };
    file = setFactAnswer(file, 'consequence', 'missense');
    expect(file.review?.facts.consequence).toBe('missense');
    expect(file.review?.decisions.BA1).toBe('deferred');
    expect(file.today).toHaveLength(0);

    file = setFactAnswer(file, 'consequence', null);
    expect(file.review?.facts.consequence).toBeUndefined();
    expect(file.review?.decisions.BA1).toBe('deferred');
  });

  it('replaces conflicting rivals atomically and drops settled keeps', () => {
    let file: CaseFile = {
      ...REAL_RYR1_CASE,
      today: [
        { code: 'BA1', strength: 'stand_alone' },
        { code: 'BS1', strength: 'strong' },
      ],
      review: { decisions: { PM2: 'deferred' }, facts: { consequence: 'missense' } },
    };
    file = replaceWithReading(file, ['BA1', 'BS1'], {
      code: 'PM2',
      strength: 'supporting',
      reason: 'Absent in gnomAD',
    });
    expect(file.today).toEqual([
      { code: 'PM2', strength: 'supporting', reason: 'Absent in gnomAD' },
    ]);
    expect(file.review?.decisions.PM2).toBeUndefined();
    expect(file.review?.decisions.BA1).toBeUndefined();
    expect(file.review?.facts.consequence).toBe('missense');

    const kept = new Set(['PM2', 'PS3']);
    const nextKept = dropSettledKeeps(kept, { PS3: ['BS3'] });
    expect([...nextKept]).toEqual(['PS3']);
  });

  it('formats code lists and review progress words cleanly', () => {
    expect(joinCodes([])).toBe('');
    expect(joinCodes(['PM2'])).toBe('PM2');
    expect(joinCodes(['BA1', 'BS1'])).toBe('BA1 and BS1');
    expect(joinCodes(['BA1', 'BS1', 'BS2'])).toBe('BA1, BS1 and BS2');
    expect(formatProgressWords({ reviewed: 0, deferred: 0, total: 0 })).toBe('Reference only');
    expect(formatProgressWords({ reviewed: 2, deferred: 0, total: 3 })).toBe('2 of 3 reviewed');
    expect(formatProgressWords({ reviewed: 3, deferred: 1, total: 3 })).toBe(
      '3 of 3 reviewed, 1 deferred',
    );
  });
});
