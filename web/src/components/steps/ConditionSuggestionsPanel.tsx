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
  const map = new Map<Inheritance, { inheritance: Inheritance; sources: string[] }>();
  for (const item of items) {
    if (item.inheritance === 'unknown') continue;
    const short = shortSourceName(item.source);
    const existing = map.get(item.inheritance);
    if (existing) {
      if (!existing.sources.includes(short)) existing.sources.push(short);
    } else {
      map.set(item.inheritance, { inheritance: item.inheritance, sources: [short] });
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

type InheritanceGroup = ReturnType<typeof groupInheritances>[number];

/** The cards already fill in their own inheritance, so these buttons show only when they add something. */
function addsToCards(groups: InheritanceGroup[], conditions: ConditionSuggestion[]): boolean {
  const onCards = new Set(conditions.map((c) => c.inheritance));
  return groups.length > 1 || groups.some((g) => !onCards.has(g.inheritance));
}

function NothingLookedUp() {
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

function CurationFilter({ query, onChange }: { query: string; onChange: (query: string) => void }) {
  return (
    <div className="field-stack">
      <label htmlFor="condition-suggestion-filter" className="t-label">
        Filter curations
      </label>
      <input
        id="condition-suggestion-filter"
        className="input"
        type="search"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search condition name, MONDO ID, inheritance, or source"
        aria-label="Filter condition suggestions"
      />
    </div>
  );
}

function CurationCards({ currentCondition, conditions, query, onApplyCondition }: Pick<
  ConditionSuggestionsPanelProps, 'currentCondition' | 'conditions' | 'onApplyCondition'
> & { query: string }) {
  if (conditions.length === 0) return null;
  const filtered = filterSuggestions(
    conditions,
    query,
    (c) => `${c.name} ${c.mondo ?? ''} ${INHERITANCE_LABELS[c.inheritance]} ${c.source}`,
  );
  if (filtered.length === 0) return <p className="t-caption">No condition suggestions match “{query}”.</p>;
  return (
    <div className="stack">
      {filtered.map((item, idx) => (
        <CurationCard key={item.key} index={idx} item={item} active={isActiveCondition(currentCondition, item)} onApply={onApplyCondition} />
      ))}
    </div>
  );
}

function InheritanceButtons({ groups, onApplyInheritance }: Pick<ConditionSuggestionsPanelProps, 'onApplyInheritance'> & {
  groups: InheritanceGroup[];
}) {
  return (
    <div className="row">
      <span className="t-label">Mode of inheritance:</span>
      {groups.map(({ inheritance, sources }, idx) => (
        <button
          key={inheritance}
          id={`btn-inh-source-choice-${idx}`}
          type="button"
          className="btn secondary sm"
          onClick={() => onApplyInheritance(inheritance, sources.join(', '))}
        >
          {INHERITANCE_LABELS[inheritance]} · {sources.join(', ')}
        </button>
      ))}
    </div>
  );
}

export function ConditionSuggestionsPanel({
  currentCondition,
  conditions,
  extraInheritances,
  onApplyCondition,
  onApplyInheritance,
}: ConditionSuggestionsPanelProps) {
  const [query, setQuery] = useState('');
  const groups = groupInheritances(collectInheritanceSuggestions(conditions, extraInheritances));
  if (conditions.length === 0 && groups.length === 0) return <NothingLookedUp />;

  return (
    <div className="stack-3">
      {conditions.length > 1 ? <CurationFilter query={query} onChange={setQuery} /> : null}
      <CurationCards currentCondition={currentCondition} conditions={conditions} query={query} onApplyCondition={onApplyCondition} />
      {addsToCards(groups, conditions) ? <InheritanceButtons groups={groups} onApplyInheritance={onApplyInheritance} /> : null}
    </div>
  );
}
