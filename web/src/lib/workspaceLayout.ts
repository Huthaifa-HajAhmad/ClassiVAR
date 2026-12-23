import type { CaseFile } from './types';

export const DEFAULT_INTERP_WIDTH = 332;
export const MIN_INTERP_WIDTH = 260;
export const MAX_INTERP_WIDTH = 520;
export const INTERP_RESIZE_STEP = 20;

const WIDTH_STORAGE_KEY = 'classivar-interp-width';
const COLLAPSED_STORAGE_KEY = 'classivar-interp-collapsed';

export function clampInterpWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_INTERP_WIDTH;
  return Math.max(MIN_INTERP_WIDTH, Math.min(MAX_INTERP_WIDTH, Math.round(width)));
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

export function summarizeCaseContext(caseFile: CaseFile): CaseContextSummary {
  const alleleId = caseFile.identity?.allele_id?.trim() || null;
  const gene = caseFile.identity?.gene?.trim() || caseFile.gene.trim();
  const protein = caseFile.identity?.protein?.trim() || '';
  const variant = caseFile.variant.trim();

  let primaryLabel = 'No variant entered';
  let secondaryLabel: string | null = null;

  if (gene && protein) {
    primaryLabel = gene;
    secondaryLabel = protein;
  } else if (variant) {
    primaryLabel = variant;
    secondaryLabel = gene && gene !== variant ? gene : null;
  } else if (gene) {
    primaryLabel = gene;
  }

  const condName = caseFile.condition?.name?.trim() || '';
  const mondo = caseFile.condition?.mondo?.trim() || '';
  let conditionLabel = 'Condition not set';
  if (condName && mondo) {
    conditionLabel = `${condName} (${mondo})`;
  } else if (condName) {
    conditionLabel = condName;
  } else if (mondo) {
    conditionLabel = mondo;
  }

  return {
    alleleId,
    primaryLabel,
    secondaryLabel,
    conditionLabel,
  };
}
