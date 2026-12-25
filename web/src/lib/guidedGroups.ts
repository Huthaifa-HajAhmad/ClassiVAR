import type { RulesBundle } from '../reviewTypes';
import type { Criterion, Observation } from './types';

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

/** The criteria whose code, title or description contains the text; all of them for an empty search. */
export function searchCriteria(criteria: Criterion[], text: string): Criterion[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return criteria;
  return criteria.filter(({ code, title, description }) =>
    [code, title, description].some((part) => part.toLowerCase().includes(needle)),
  );
}

/** The kept observations that name at least one of the criteria. */
export function observationsForCriteria(observations: Observation[], criteria: Criterion[]): Observation[] {
  const codes = new Set(criteria.map((c) => c.code));
  return observations.filter((obs) => obs.codes.some((code) => codes.has(code)));
}
