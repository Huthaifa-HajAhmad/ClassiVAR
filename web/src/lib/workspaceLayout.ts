import type { CaseFile } from './types';

export const DEFAULT_INTERP_WIDTH = 332;
export const MIN_INTERP_WIDTH = 260;
export const MAX_INTERP_WIDTH = 520;
const INTERP_RESIZE_STEP = 20;

const WIDTH_STORAGE_KEY = 'classivar-interp-width';
const COLLAPSED_STORAGE_KEY = 'classivar-interp-collapsed';

export function clampInterpWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_INTERP_WIDTH;
  return Math.max(MIN_INTERP_WIDTH, Math.min(MAX_INTERP_WIDTH, Math.round(width)));
}

/** The panel width after a key press on its edge, or null for a key that does not resize. */
export function interpWidthForKey(key: string, width: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return clampInterpWidth(width + INTERP_RESIZE_STEP);
    case 'ArrowRight':
      return clampInterpWidth(width - INTERP_RESIZE_STEP);
    case 'Home':
      return MIN_INTERP_WIDTH;
    case 'End':
      return MAX_INTERP_WIDTH;
    case 'Enter':
    case ' ':
      return DEFAULT_INTERP_WIDTH;
    default:
      return null;
  }
}

export function readStoredInterpWidth(): number {
  try {
    const raw = window.localStorage.getItem(WIDTH_STORAGE_KEY);
    if (!raw) return DEFAULT_INTERP_WIDTH;
    return clampInterpWidth(Number(raw));
  } catch {
    return DEFAULT_INTERP_WIDTH;
  }
}

export function writeStoredInterpWidth(width: number): void {
  try {
    window.localStorage.setItem(WIDTH_STORAGE_KEY, String(clampInterpWidth(width)));
  } catch {
    /* ignore storage restrictions */
  }
}

export function readStoredInterpCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeStoredInterpCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(COLLAPSED_STORAGE_KEY, collapsed ? 'true' : 'false');
  } catch {
    /* ignore storage restrictions */
  }
}

export interface CaseContextSummary {
  alleleId: string | null;
  primaryLabel: string;
  secondaryLabel: string | null;
  conditionLabel: string;
}

function trimmed(text: string | null | undefined): string {
  return text?.trim() ?? '';
}

function variantLabels(caseFile: CaseFile): Pick<CaseContextSummary, 'primaryLabel' | 'secondaryLabel'> {
  const gene = trimmed(caseFile.identity?.gene) || caseFile.gene.trim();
  const protein = trimmed(caseFile.identity?.protein);
  const variant = caseFile.variant.trim();
  if (gene && protein) return { primaryLabel: gene, secondaryLabel: protein };
  if (variant) return { primaryLabel: variant, secondaryLabel: gene === variant ? null : gene || null };
  return { primaryLabel: gene || 'No variant entered', secondaryLabel: null };
}

function describeCondition(condition: CaseFile['condition']): string {
  const name = trimmed(condition?.name);
  const mondo = trimmed(condition?.mondo);
  if (name && mondo) return `${name} (${mondo})`;
  return name || mondo || 'Condition not set';
}

export function summarizeCaseContext(caseFile: CaseFile): CaseContextSummary {
  return {
    alleleId: trimmed(caseFile.identity?.allele_id) || null,
    ...variantLabels(caseFile),
    conditionLabel: describeCondition(caseFile.condition),
  };
}
