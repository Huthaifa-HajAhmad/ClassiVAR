import { useState } from 'react';
import {
  collectInheritanceSuggestions,
  filterSuggestions,
  INHERITANCE_LABELS,
  type ConditionSuggestion,
  type InheritanceSuggestion,
} from '../../lib/intake';
import type { Condition, Inheritance } from '../../lib/types';
import { IconSearch } from '../Icons';
import { CurationCard } from './CurationCard';

function shortSourceName(source: string): string {
  return source.replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

function groupInheritances(items: readonly InheritanceSuggestion[]) {
  const map = new Map<Inheritance, { inheritance: Inheritance; sources: string[]; fullSource: string }>();
  for (const item of items) {
    if (item.inheritance === 'unknown') continue;
    const short = shortSourceName(item.source);
    const existing = map.get(item.inheritance);
    if (existing) {
      if (!existing.sources.includes(short)) existing.sources.push(short);
    } else {
      map.set(item.inheritance, { inheritance: item.inheritance, sources: [short], fullSource: item.source });
    }
  }
  return [...map.values()];
}

function isActiveCondition(current: Condition | null | undefined, item: ConditionSuggestion): boolean {
  if (!current) return false;
  // Two curations can name the same condition with a different inheritance. Only one of them is in use.
  if (item.inheritance !== 'unknown' && item.inheritance !== current.inheritance) return false;
  if (current.mondo && item.mondo) {
    return current.mondo.toUpperCase() === item.mondo.toUpperCase();
  }
  return current.name.trim().toLowerCase() === item.name.trim().toLowerCase();
}

interface ConditionSuggestionsPanelProps {
  currentCondition?: Condition | null;
  conditions: ConditionSuggestion[];
  extraInheritances: InheritanceSuggestion[];
  onApplyCondition: (suggestion: ConditionSuggestion) => void;
  onApplyInheritance: (inheritance: Inheritance, source: string) => void;
}

export function ConditionSuggestionsPanel({
  currentCondition,
  conditions,
  extraInheritances,
  onApplyCondition,
  onApplyInheritance,
}: ConditionSuggestionsPanelProps) {
  const [query, setQuery] = useState('');
  const groupedInheritances = groupInheritances(collectInheritanceSuggestions(conditions, extraInheritances));

  if (conditions.length === 0 && groupedInheritances.length === 0) {
    return (
      <div className="empty-state">
        <IconSearch size={18} />
        <span className="empty-state-title">No curations looked up for this gene yet</span>
        <span className="t-caption">
          Select ClinGen validity or Gene2Phenotype above to check public disease ratings.
        </span>
      </div>
    );
  }

  // The cards already fill in their own inheritance, so this group only adds what they cannot.
  const onCards = new Set(conditions.map((c) => c.inheritance));
  const showInheritances = groupedInheritances.length > 1 || groupedInheritances.some((g) => !onCards.has(g.inheritance));

  const filteredConditions = filterSuggestions(
    conditions,
    query,
    (c) => `${c.name} ${c.mondo ?? ''} ${INHERITANCE_LABELS[c.inheritance]} ${c.source}`,
  );

  return (
    <div className="stack-3">
      {conditions.length > 1 ? (
        <div className="field-stack">
          <label htmlFor="condition-suggestion-filter" className="t-label">
            Filter curations
          </label>
          <input
            id="condition-suggestion-filter"
            className="input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search condition name, MONDO ID, inheritance, or source"
            aria-label="Filter condition suggestions"
          />
        </div>
      ) : null}

      {filteredConditions.length > 0 ? (
        <div className="stack">
          {filteredConditions.map((item, idx) => (
            <CurationCard key={item.key} index={idx} item={item} active={isActiveCondition(currentCondition, item)} onApply={onApplyCondition} />
          ))}
        </div>
      ) : conditions.length > 0 ? (
        <p className="t-caption">No condition suggestions match “{query}”.</p>
      ) : null}

      {showInheritances ? (
        <div className="row">
          <span className="t-label">Mode of inheritance:</span>
          {groupedInheritances.map((group, idx) => (
            <button
              key={group.inheritance}
              id={`btn-inh-source-choice-${idx}`}
              type="button"
              className="btn secondary sm"
              onClick={() =>
                onApplyInheritance(group.inheritance, `${group.sources.join(', ')}`)
              }
            >
              {INHERITANCE_LABELS[group.inheritance]} · {group.sources.join(', ')}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
