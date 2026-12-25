import { conditionParts } from './conditionParts';
import type { CaseFile } from './types';

/** A pause this long between two keystrokes starts a new undo step. */
export const TYPING_PAUSE_MS = 1000;

type TypedField = 'variant' | 'gene' | 'condition name';

/** The parts of a case an edit may change besides the text itself, because they depend on it. */
const DEPENDENT_KEYS: Record<TypedField, readonly (keyof CaseFile)[]> = {
  variant: ['variant', 'identity'],
  gene: ['gene', 'gene_decision'],
  'condition name': ['condition', 'gene_decision', 'comparison_record'],
};

function isNameTyped(before: CaseFile['condition'], after: CaseFile['condition']): boolean {
  const old = conditionParts(before);
  const now = conditionParts(after);
  // A chosen suggestion also sets a MONDO id or the inheritance; typing a name sets neither.
  return old.name !== now.name && !now.mondo && old.inheritance === now.inheritance;
}

function changedTextField(before: CaseFile, after: CaseFile): TypedField | null {
  if (before.variant !== after.variant) return after.identity ? null : 'variant';
  if (before.gene !== after.gene) return 'gene';
  return isNameTyped(before.condition, after.condition) ? 'condition name' : null;
}

/**
 * The text box an edit was typed in, or null for any other edit. These boxes update the
 * case on every keystroke, so undo uses this to treat a run of keystrokes as one step.
 */
export function typedField(before: CaseFile, after: CaseFile): TypedField | null {
  const field = changedTextField(before, after);
  if (!field) return null;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)] as (keyof CaseFile)[]);
  const others = [...keys].filter((key) => before[key] !== after[key] && !DEPENDENT_KEYS[field].includes(key));
  return others.length === 0 ? field : null;
}
