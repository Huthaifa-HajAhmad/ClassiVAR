import type { RulesBundle } from '../reviewTypes';
import type { Criterion } from './types';

export interface GuidedEntry {
  group: { id: string; label: string; question: string; codes: readonly string[] };
  items: Criterion[];
  helper: string | null;
}

export function buildGuidedGroups(
  bundle: RulesBundle | null,
  activeCriteria: Criterion[],
): GuidedEntry[] {
  if (bundle && bundle.path.length > 0) {
    const byCode = new Map(activeCriteria.map((c) => [c.code, c]));
    return bundle.path.map((step) => ({
      group: { id: step.id, label: step.name, question: step.question, codes: step.criteria },
      items: step.criteria
        .map((code) => byCode.get(code))
        .filter((c): c is Criterion => Boolean(c)),
      helper: step.helper,
    }));
  }
  // Rules without a review path: one plain list, because the order is the rules' to give.
  const codes = activeCriteria.map((c) => c.code);
  const group = { id: 'all', label: 'All criteria', question: 'Which criteria does the evidence meet?', codes };
  return activeCriteria.length > 0 ? [{ group, items: activeCriteria, helper: null }] : [];
}
