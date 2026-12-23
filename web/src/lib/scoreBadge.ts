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
  const m = detail.match(pattern);
  if (!m) return null;
  const value = Number(m[1]);
  return Number.isFinite(value) ? { text: m[1], value } : null;
}

function calibratedReading(id: string, value: number): { code: string; strength: string } | null {
  try {
    const reading = readPredictor(id, value);
    return reading ? { code: reading.code, strength: reading.strength } : null;
  } catch {
    return null;
  }
}

function fallbackCalibrated(id: 'revel' | 'alphamissense' | 'spliceai', v: number): { code: string; strength: string } | null {
  if (id === 'revel') {
    if (v >= 0.932) return { code: 'PP3', strength: 'strong' };
    if (v >= 0.773) return { code: 'PP3', strength: 'moderate' };
    if (v >= 0.644) return { code: 'PP3', strength: 'supporting' };
    if (v <= 0.003) return { code: 'BP4', strength: 'very_strong' };
    if (v <= 0.016) return { code: 'BP4', strength: 'strong' };
    if (v <= 0.183) return { code: 'BP4', strength: 'moderate' };
    if (v <= 0.29) return { code: 'BP4', strength: 'supporting' };
    return null;
  }
  if (id === 'alphamissense') {
    if (v >= 0.99) return { code: 'PP3', strength: 'strong' };
    if (v >= 0.906) return { code: 'PP3', strength: 'moderate' };
    if (v >= 0.792) return { code: 'PP3', strength: 'supporting' };
    if (v <= 0.099) return { code: 'BP4', strength: 'moderate' };
    if (v <= 0.169) return { code: 'BP4', strength: 'supporting' };
    return null;
  }
  if (v >= 0.2) return { code: 'PP3', strength: 'supporting' };
  if (v <= 0.1) return { code: 'BP4', strength: 'supporting' };
  return null;
}

function badgeFromCalibrated(
  id: 'revel' | 'alphamissense' | 'spliceai',
  num: { text: string; value: number },
  prefix = '',
): ScoreBadge {
  const reading = calibratedReading(id, num.value) ?? fallbackCalibrated(id, num.value);
  if (!reading) return { label: `${prefix}${num.text} · Indeterminate`, cls: 'panel-amber' };
  const cls = reading.code.startsWith('P') ? 'panel-red' : 'panel-green';
  return {
    label: prefix ? `${prefix}${num.text} · ${reading.code} ${formatStrength(reading.strength)}` : `${reading.code} ${formatStrength(reading.strength)}`,
    cls,
  };
}

function predictorBadge(lowerTitle: string, detail: string): ScoreBadge | null {
  if (lowerTitle.startsWith('revel')) {
    const n = matchNumber(detail, /score\s+(-?\d+(?:\.\d+)?)/i);
    return n ? badgeFromCalibrated('revel', n) : null;
  }
  if (lowerTitle.startsWith('alphamissense')) {
    const n = matchNumber(detail, /(?:score\s+|:\s*)(0(?:\.\d+)?|1(?:\.0+)?)/i);
    return n ? badgeFromCalibrated('alphamissense', n) : null;
  }
  if (lowerTitle.startsWith('spliceai')) {
    const n = matchNumber(detail, /(?:max delta|score)\s+(-?\d+(?:\.\d+)?)/i);
    return n ? badgeFromCalibrated('spliceai', n, 'Δ ') : null;
  }
  if (lowerTitle.startsWith('cadd')) {
    const n = matchNumber(detail, /(?:score|PHRED)\s+(-?\d+(?:\.\d+)?)/i);
    if (!n) return null;
    const cls = n.value >= 25 ? 'panel-red' : n.value >= 15 ? 'panel-amber' : 'panel-green';
    return { label: `PHRED ${n.text}`, cls };
  }
  if (lowerTitle.startsWith('popeve')) {
    const n = matchNumber(detail, /score\s+(-?\d+(?:\.\d+)?)/i);
    if (!n) return null;
    return { label: n.text, cls: n.value <= -2.5 ? 'panel-red' : n.value <= -1.0 ? 'panel-amber' : 'panel-green' };
  }
  if (lowerTitle.startsWith('esm-1v')) {
    const n = matchNumber(detail, /score\s+(-?\d+(?:\.\d+)?)/i);
    if (!n) return null;
    return { label: n.text, cls: n.value <= -5.0 ? 'panel-red' : n.value <= -2.0 ? 'panel-amber' : 'panel-green' };
  }
  if (lowerTitle.startsWith('eve')) {
    const n = matchNumber(detail, /score\s+(-?\d+(?:\.\d+)?)/i);
    if (!n) return null;
    return { label: n.text, cls: n.value >= 5.0 ? 'panel-red' : n.value >= 0.0 ? 'panel-amber' : 'panel-green' };
  }
  if (lowerTitle.startsWith('pangolin')) {
    const n = matchNumber(detail, /score\s+(-?\d+(?:\.\d+)?)/i);
    if (!n) return null;
    const mag = Math.abs(n.value);
    return { label: `Δ ${n.text}`, cls: mag >= 0.2 ? 'panel-red' : mag >= 0.1 ? 'panel-amber' : 'panel-green' };
  }
  return null;
}

function gnomadBadge(detail: string): ScoreBadge | null {
  if (/absent from gnomad/i.test(detail)) return { label: 'Absent · 0 alleles', cls: 'panel-amber' };
  if (/AN = 0|no exome or genome allele counts/i.test(detail)) {
    return { label: 'AN = 0 · No coverage', cls: 'panel-amber' };
  }
  const m = detail.match(/AF\s+([0-9.eE+-]+)/);
  if (!m) return null;
  const af = Number(m[1]);
  if (!Number.isFinite(af)) return null;
  const cls = af >= 0.05 ? 'panel-green' : af >= 0.001 ? 'panel-amber' : 'neutral';
  return { label: `AF ${m[1]}`, cls };
}

function ratingChipClass(detail: string): ScoreBadge | null {
  const lower = detail.toLowerCase();
  if (/\b(?:green\s*\(high\)|definitive|strong)\b/.test(lower)) {
    const match = detail.match(/\b(green\s*\(high\)|Definitive|Strong)\b/i);
    return match ? { label: match[1], cls: 'panel-green' } : null;
  }
  if (/\b(?:amber|moderate|limited)\b/.test(lower)) {
    const match = detail.match(/\b(amber\s*\([^)]+\)|amber|Moderate|Limited)\b/i);
    return match ? { label: match[1], cls: 'panel-amber' } : null;
  }
  if (/\b(?:red\b|disputed|refuted)\b/.test(lower)) {
    const match = detail.match(/\b(red\s*\([^)]+\)|red|Disputed|Refuted)\b/i);
    return match ? { label: match[1], cls: 'panel-red' } : null;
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
