import type { EvidenceReading } from '../generated/engine';
import { readPredictor } from '../reviewEngine';

export interface ScoreBadge {
  label: string;
  cls: 'panel-red' | 'panel-amber' | 'panel-green' | 'neutral';
}

const STRENGTH_LABELS: Record<string, string> = {
  supporting: 'Supporting',
  moderate: 'Moderate',
  strong: 'Strong',
  very_strong: 'Very Strong',
  stand_alone: 'Stand-alone',
};

function formatStrength(raw: string): string {
  return STRENGTH_LABELS[raw] ?? raw;
}

function matchNumber(detail: string, pattern: RegExp): { text: string; value: number } | null {
  const text = detail.match(pattern)?.[1];
  const value = Number(text);
  return text && Number.isFinite(value) ? { text, value } : null;
}

/** A number as the sources write it, also with an exponent (`1.0e-2` is 0.01). */
const NUMBER = String.raw`(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)`;
const AFTER_SCORE = new RegExp(String.raw`score\s+${NUMBER}`, 'i');

/** The class of a calibrated score comes from the active rules, never from numbers in this file. */
function badgeFromCalibrated(
  id: 'revel' | 'alphamissense' | 'spliceai',
  num: { text: string; value: number },
  prefix = '',
): ScoreBadge {
  let reading: EvidenceReading | null;
  try {
    reading = readPredictor(id, num.value);
  } catch {
    // The active rules have no table for this tool: show the score alone.
    return { label: `${prefix}${num.text}`, cls: 'neutral' };
  }
  if (!reading) return { label: `${prefix}${num.text} · Indeterminate`, cls: 'panel-amber' };
  const words = `${reading.code} ${formatStrength(reading.strength)}`;
  return {
    label: prefix ? `${prefix}${num.text} · ${words}` : words,
    cls: reading.code.startsWith('P') ? 'panel-red' : 'panel-green',
  };
}

/** Tools without a calibrated table in the rules: the score is shown without a colour that would suggest a class. */
const REFERENCE_TOOLS = [
  { tool: 'cadd', score: new RegExp(String.raw`(?:score|PHRED)\s+${NUMBER}`, 'i'), prefix: 'PHRED ' },
  { tool: 'popeve', score: AFTER_SCORE, prefix: '' },
  { tool: 'esm-1v', score: AFTER_SCORE, prefix: '' },
  { tool: 'eve', score: AFTER_SCORE, prefix: '' },
  { tool: 'pangolin', score: AFTER_SCORE, prefix: 'Δ ' },
] as const;

function predictorBadge(lowerTitle: string, detail: string): ScoreBadge | null {
  if (lowerTitle.startsWith('revel')) {
    const n = matchNumber(detail, AFTER_SCORE);
    return n ? badgeFromCalibrated('revel', n) : null;
  }
  if (lowerTitle.startsWith('alphamissense')) {
    const n = matchNumber(detail, new RegExp(String.raw`(?:score\s+|:\s*)${NUMBER}`, 'i'));
    return n ? badgeFromCalibrated('alphamissense', n) : null;
  }
  if (lowerTitle.startsWith('spliceai')) {
    const n = matchNumber(detail, new RegExp(String.raw`(?:max delta|score)\s+${NUMBER}`, 'i'));
    return n ? badgeFromCalibrated('spliceai', n, 'Δ ') : null;
  }
  const reference = REFERENCE_TOOLS.find(({ tool }) => lowerTitle.startsWith(tool));
  const n = reference && matchNumber(detail, reference.score);
  return n ? { label: `${reference.prefix}${n.text}`, cls: 'neutral' } : null;
}

function gnomadBadge(detail: string): ScoreBadge | null {
  if (/absent from gnomad/i.test(detail)) return { label: 'Absent · 0 alleles', cls: 'panel-amber' };
  if (/AN = 0|no exome or genome allele counts/i.test(detail)) {
    return { label: 'AN = 0 · No coverage', cls: 'panel-amber' };
  }
  const frequency = matchNumber(detail, /AF\s+([0-9.eE+-]+)/);
  return frequency && { label: `AF ${frequency.text}`, cls: 'neutral' };
}

const RATINGS = [
  { words: /\b(green\s*\(high\)|definitive|strong)\b/i, cls: 'panel-green' },
  { words: /\b(amber\s*\([^)]+\)|amber|moderate|limited)\b/i, cls: 'panel-amber' },
  { words: /\b(red\s*\([^)]+\)|red|disputed|refuted)\b/i, cls: 'panel-red' },
] as const;

function ratingChipClass(detail: string): ScoreBadge | null {
  for (const { words, cls } of RATINGS) {
    const label = detail.match(words)?.[1];
    if (label) return { label, cls };
  }
  return null;
}

export function scoreBadgeForItem(title: string, detail: string): ScoreBadge | null {
  const lowerTitle = title.trim().toLowerCase();
  const pred = predictorBadge(lowerTitle, detail);
  if (pred) return pred;
  if (lowerTitle.startsWith('gnomad')) return gnomadBadge(detail);
  return ratingChipClass(detail);
}
