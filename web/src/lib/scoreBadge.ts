import type { GeneLink, LookupItem, Measure, Support, Tool } from '../generated/lookup';
import { readPredictor, rulesBundle } from '../reviewEngine';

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

/**
 * Only the chosen tool shows a strength. It comes from the active rules, never from numbers in this file.
 */
function scoreBadge(tool: Tool, value: number, chosenTool: string | null): ScoreBadge {
  const prefix = PREFIXES[tool] ?? '';
  if (tool !== chosenTool || !rulesBundle().helpers.predictors.some(({ id }) => id === tool)) {
    // Not the chosen tool, or the active rules have no limits for it. A colour would suggest a class.
    return { label: `${prefix}${Number(value.toPrecision(4))}`, cls: 'neutral' };
  }
  const reading = readPredictor(tool, value);
  // Shown exactly: a rounded score could look like the limit it did not reach.
  const score = `${prefix}${value}`;
  if (!reading) return { label: `${score} · Indeterminate`, cls: 'panel-amber' };
  const words = `${reading.code} ${formatStrength(reading.strength)}`;
  return {
    label: prefix ? `${score} · ${words}` : words,
    cls: reading.code.startsWith('P') ? 'panel-red' : 'panel-green',
  };
}

function measureBadge(measure: Measure, chosenTool: string | null): ScoreBadge | null {
  switch (measure.kind) {
    case 'score':
      return scoreBadge(measure.tool, measure.value, chosenTool);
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

export function badgeForItem(
  { measure, gene_link }: Pick<LookupItem, 'measure' | 'gene_link'>,
  chosenTool: string | null | undefined = null,
): ScoreBadge | null {
  if (measure) return measureBadge(measure, chosenTool);
  return gene_link ? ratingBadge(gene_link) : null;
}

/** What a missense or splicing tool reads. Tools that read neither are left out. */
const LOOKS_AT: Partial<Record<Tool, 'Protein effect' | 'Splicing'>> = {
  revel: 'Protein effect',
  alphamissense: 'Protein effect',
  popeve: 'Protein effect',
  eve: 'Protein effect',
  esm1v: 'Protein effect',
  spliceai: 'Splicing',
  pangolin: 'Splicing',
};

export function scoreContext(measure: Measure | undefined): { looksAt: string | null; caveat: string | null } {
  if (measure?.kind !== 'score') return { looksAt: null, caveat: null };
  const calibrated = rulesBundle().helpers.predictors.some(({ id }) => id === measure.tool);
  return {
    looksAt: LOOKS_AT[measure.tool] ?? null,
    caveat: calibrated ? null : 'No calibrated cut-off in the loaded rules: shown for context only.',
  };
}
