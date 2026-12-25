import type { EvidenceReading } from '../generated/engine';
import type { GeneLink, LookupItem, Measure, Support, Tool } from '../generated/lookup';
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

const PREFIXES: Partial<Record<Tool, string>> = { spliceai: 'Δ ', pangolin: 'Δ ', cadd: 'PHRED ' };

/** The class of a calibrated score comes from the active rules, never from numbers in this file. */
function scoreBadge(tool: Tool, value: number): ScoreBadge {
  const prefix = PREFIXES[tool] ?? '';
  let reading: EvidenceReading | null;
  try {
    reading = readPredictor(tool, value);
  } catch {
    // The active rules have no table for this tool. A colour would suggest a class.
    return { label: `${prefix}${Number(value.toPrecision(4))}`, cls: 'neutral' };
  }
  // Shown exactly: a rounded score could look like the limit it did not reach.
  const score = `${prefix}${value}`;
  if (!reading) return { label: `${score} · Indeterminate`, cls: 'panel-amber' };
  const words = `${reading.code} ${formatStrength(reading.strength)}`;
  return {
    label: prefix ? `${score} · ${words}` : words,
    cls: reading.code.startsWith('P') ? 'panel-red' : 'panel-green',
  };
}

function measureBadge(measure: Measure): ScoreBadge | null {
  switch (measure.kind) {
    case 'score':
      return scoreBadge(measure.tool, measure.value);
    case 'frequency':
      return { label: `AF ${measure.value === 0 ? '0' : measure.value.toExponential(3)}`, cls: 'neutral' };
    case 'absent':
      return { label: 'Absent · 0 alleles', cls: 'panel-amber' };
    case 'no_coverage':
      return { label: 'AN = 0 · No coverage', cls: 'panel-amber' };
    case 'citations':
      return null;
  }
}

const SUPPORT_COLOURS: Record<Support, ScoreBadge['cls']> = {
  high: 'panel-green',
  some: 'panel-amber',
  low: 'panel-red',
  unknown: 'neutral',
};

function ratingBadge({ rating, support }: GeneLink): ScoreBadge | null {
  return rating ? { label: rating, cls: SUPPORT_COLOURS[support] } : null;
}

export function badgeForItem({ measure, gene_link }: Pick<LookupItem, 'measure' | 'gene_link'>): ScoreBadge | null {
  if (measure) return measureBadge(measure);
  return gene_link ? ratingBadge(gene_link) : null;
}
