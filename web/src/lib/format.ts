import type { Assessment, AssessmentItem, ClassKey, ClassMinPoints } from './types';

export function hasCountedEvidence(assessment: Assessment): boolean {
  return assessment.items.some((item) => item.counted);
}

export function isAssessmentWithheld(assessment: Assessment): boolean {
  return assessment.classification === null && hasCountedEvidence(assessment);
}

export const CLASS_KEYS: readonly ClassKey[] = [
  'benign',
  'likely_benign',
  'vus',
  'likely_pathogenic',
  'pathogenic',
];

export const CLASS_LABELS: Record<ClassKey, string> = {
  benign: 'Benign',
  likely_benign: 'Likely benign',
  vus: 'Uncertain significance (VUS)',
  likely_pathogenic: 'Likely pathogenic',
  pathogenic: 'Pathogenic',
};

export const CLASS_SHORT: Record<ClassKey, string> = {
  benign: 'B',
  likely_benign: 'LB',
  vus: 'VUS',
  likely_pathogenic: 'LP',
  pathogenic: 'P',
};

export const SCALE_MIN = -8;
export const SCALE_MAX = 12;

export const SCALE_ZONES: readonly { key: ClassKey; from: number; to: number }[] = [
  { key: 'benign', from: -8, to: -6 },
  { key: 'likely_benign', from: -6, to: 0 },
  { key: 'vus', from: 0, to: 6 },
  { key: 'likely_pathogenic', from: 6, to: 10 },
  { key: 'pathogenic', from: 10, to: 12 },
];

export function formatPoints(points: number): string {
  if (points > 0) return `+${points}`;
  if (points < 0) return `−${Math.abs(points)}`;
  return '0';
}

export function classKeyFromLabel(label: string | null): ClassKey | null {
  if (!label) return null;
  const norm = label.trim().toLowerCase();
  if (norm === 'pathogenic' || norm === 'p') return 'pathogenic';
  if (norm === 'likely pathogenic' || norm === 'likely_pathogenic' || norm === 'lp') return 'likely_pathogenic';
  if (norm === 'likely benign' || norm === 'likely_benign' || norm === 'lb') return 'likely_benign';
  if (norm === 'benign' || norm === 'b') return 'benign';
  if (norm.includes('vus') || norm.includes('uncertain')) return 'vus';
  return null;
}

export function angleForPoints(points: number, min = SCALE_MIN, max = SCALE_MAX): number {
  const span = Math.max(1, max - min);
  const clamped = Math.max(0, Math.min(1, (points - min) / span));
  return Math.PI * (1 - clamped);
}

export function polarPoint(
  cx: number,
  cy: number,
  radius: number,
  angle: number,
): [number, number] {
  return [cx + radius * Math.cos(angle), cy - radius * Math.sin(angle)];
}

export interface TrackStep {
  code: string;
  direction: 'pathogenic' | 'benign';
  points: number;
  from: number;
  to: number;
}

export function buildTrackSteps(items: AssessmentItem[]): TrackStep[] {
  const counted = items
    .filter((item) => item.counted && item.points !== 0)
    .slice()
    .sort((a, b) => {
      const dirA = a.points < 0 ? 1 : 0;
      const dirB = b.points < 0 ? 1 : 0;
      if (dirA !== dirB) return dirA - dirB;
      const magDiff = Math.abs(b.points) - Math.abs(a.points);
      if (magDiff !== 0) return magDiff;
      return a.code.localeCompare(b.code);
    });

  let total = 0;
  return counted.map((item) => {
    const from = total;
    total += item.points;
    return {
      code: item.code,
      direction: item.points < 0 ? 'benign' : 'pathogenic',
      points: item.points,
      from,
      to: total,
    };
  });
}

export const DEFAULT_CLASS_MIN_POINTS: ClassMinPoints = {
  likelyBenign: -6,
  vus: 0,
  likelyPathogenic: 6,
  pathogenic: 10,
};

export interface ScaleZone {
  key: ClassKey;
  from: number;
  to: number;
}

export interface WidenedScale {
  min: number;
  max: number;
  zones: ScaleZone[];
  thresholds: ClassMinPoints;
}

export function buildWidenedScale(
  steps: TrackStep[],
  thresholds: ClassMinPoints = DEFAULT_CLASS_MIN_POINTS,
): WidenedScale {
  let min = thresholds.likelyBenign - 2;
  let max = thresholds.pathogenic + 2;
  for (const step of steps) {
    min = Math.min(min, step.from, step.to);
    max = Math.max(max, step.from, step.to);
  }
  const zones: ScaleZone[] = [
    { key: 'benign', from: min, to: thresholds.likelyBenign },
    { key: 'likely_benign', from: thresholds.likelyBenign, to: thresholds.vus },
    { key: 'vus', from: thresholds.vus, to: thresholds.likelyPathogenic },
    { key: 'likely_pathogenic', from: thresholds.likelyPathogenic, to: thresholds.pathogenic },
    { key: 'pathogenic', from: thresholds.pathogenic, to: max },
  ];
  return { min, max, zones, thresholds };
}

export function scaleRangeForSteps(steps: TrackStep[]): { min: number; max: number } {
  const { min, max } = buildWidenedScale(steps);
  return { min, max };
}

export function summarizeTrackSteps(steps: TrackStep[]): string {
  if (steps.length === 0) return 'No counted criteria yet.';
  const total = steps[steps.length - 1].to;
  const parts = steps.map((s) => `${s.code} ${formatPoints(s.points)} → ${formatPoints(s.to)}`);
  const unit = Math.abs(total) === 1 ? 'point' : 'points';
  return `${parts.join(', ')}. Total ${formatPoints(total)} ${unit}.`;
}
