import { describe, expect, it } from 'vitest';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import {
  angleForPoints,
  buildTrackSteps,
  buildWidenedScale,
  classKeyFromLabel,
  formatPoints,
  isAssessmentWithheld,
  summarizeTrackSteps,
} from './format';

describe('format helpers', () => {
  it('formats points with a true minus sign', () => {
    expect(formatPoints(4)).toBe('+4');
    expect(formatPoints(-4)).toBe('−4');
    expect(formatPoints(0)).toBe('0');
  });

  it('maps assessment classification labels to class keys', () => {
    expect(classKeyFromLabel('Pathogenic')).toBe('pathogenic');
    expect(classKeyFromLabel('Likely pathogenic')).toBe('likely_pathogenic');
    expect(classKeyFromLabel('Uncertain significance (VUS)')).toBe('vus');
    expect(classKeyFromLabel('Likely benign')).toBe('likely_benign');
    expect(classKeyFromLabel('Benign')).toBe('benign');
    expect(classKeyFromLabel(null)).toBeNull();
  });

  it('builds cumulative steps skipping uncounted items', () => {
    const steps = buildTrackSteps([
      { code: 'PP5', points: 0, counted: false },
      { code: 'PM2', points: 1, counted: true },
      { code: 'PS4', points: 4, counted: true },
      { code: 'BP7', points: -1, counted: true },
    ]);
    expect(steps.map((s) => s.code)).toEqual(['PS4', 'PM2', 'BP7']);
    expect(steps[0]!.from).toBe(0);
    expect(steps[2]!.to).toBe(4);
    expect(summarizeTrackSteps(steps)).toBe('PS4 +4 → +4, PM2 +1 → +5, BP7 −1 → +4. Total +4 points.');
  });

  it('maps lowest point to pi and highest to 0', () => {
    expect(angleForPoints(-8)).toBeCloseTo(Math.PI, 4);
    expect(angleForPoints(12)).toBeCloseTo(0, 4);
  });

  it('builds one widened scale shared by zones, needle, and custom thresholds', () => {
    const steps = buildTrackSteps([
      { code: 'PVS1', points: 8, counted: true },
      { code: 'PS1', points: 4, counted: true },
      { code: 'PS4', points: 4, counted: true },
      { code: 'BS1', points: -4, counted: true },
    ]);
    const widened = buildWidenedScale(steps, BUILTIN_CLASS_MIN_POINTS);
    expect(widened.min).toBe(-8);
    expect(widened.max).toBe(16);
    const pZone = widened.zones.find((z) => z.key === 'pathogenic')!;
    expect(pZone.from).toBe(10);
    expect(pZone.to).toBe(16);
    const needle = angleForPoints(12, widened.min, widened.max);
    expect(needle).toBeLessThan(angleForPoints(pZone.from, widened.min, widened.max));
    expect(needle).toBeGreaterThan(angleForPoints(pZone.to, widened.min, widened.max));

    const custom = buildWidenedScale([], { likelyBenign: -4, vus: 0, likelyPathogenic: 5, pathogenic: 9 });
    expect(custom.min).toBe(-6);
    expect(custom.max).toBe(11);
    expect(custom.zones.find((z) => z.key === 'pathogenic')).toMatchObject({ from: 9, to: 11 });
    expect(custom.zones.find((z) => z.key === 'likely_benign')).toMatchObject({ from: -4, to: 0 });
  });

  it('treats null class as withheld only when counted evidence exists', () => {
    const base = { status: 'UNVERIFIED rules v0.17.0-draft', points: 0, classification: null, warnings: [], classMinPoints: BUILTIN_CLASS_MIN_POINTS };
    expect(isAssessmentWithheld({ ...base, items: [], reasons: ['No evidence applied yet.'] })).toBe(false);
    expect(
      isAssessmentWithheld({
        ...base,
        items: [{ code: 'PP5', points: 0, counted: false }],
        reasons: ['PP5 is discouraged and not counted.'],
      }),
    ).toBe(false);
    expect(
      isAssessmentWithheld({
        ...base,
        items: [
          { code: 'PM2', points: 1, counted: true },
          { code: 'BA1', points: -8, counted: true },
        ],
        reasons: ['PM2 and BA1 conflict.'],
      }),
    ).toBe(true);
  });
});
