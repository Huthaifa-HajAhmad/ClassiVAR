import { useState } from 'react';
import {
  collectInheritanceSuggestions,
  filterSuggestions,
  PROVENANCE_LABELS,
  type ConditionSuggestion,
  type InheritanceSuggestion,
} from '../../lib/intake';
import type { Condition, Inheritance } from '../../lib/types';
import { IconCheck, IconSearch } from '../Icons';

const INH_LABELS: Record<Inheritance, string> = {
  autosomal_dominant: 'Autosomal dominant (AD)',
  autosomal_recessive: 'Autosomal recessive (AR)',
  x_linked: 'X-linked (XL)',
  semidominant: 'Semidominant (SD)',
  mitochondrial: 'Mitochondrial (MT)',
  unknown: 'Unknown',
};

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
  onApplyMondo: (mondo: string, source: string) => void;
  onApplyInheritance: (inheritance: Inheritance, source: string) => void;
}

export function ConditionSuggestionsPanel({
  currentCondition,
  conditions,
  extraInheritances,
  onApplyCondition,
  onApplyMondo,
  onApplyInheritance,
}: ConditionSuggestionsPanelProps) {
  const [query, setQuery] = useState('');
  const groupedInheritances = groupInheritances(collectInheritanceSuggestions(conditions, extraInheritances));

  if (conditions.length === 0 && groupedInheritances.length === 0) {
    return (
      <div className="empty-state">
        <IconSearch size={18} />
        <span className="empty-state-title">No curations cached for this gene yet</span>
        <span className="t-caption">
          Select ClinGen validity or Gene2Phenotype above to check public disease ratings.
        </span>
      </div>
    );
  }

  const filteredConditions = filterSuggestions(
    conditions,
    query,
    (c) => `${c.name} ${c.mondo ?? ''} ${INH_LABELS[c.inheritance]} ${c.source}`,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {conditions.length > 1 ? (
        <div className="field">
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filteredConditions.map((item, idx) => {
            const active = isActiveCondition(currentCondition, item);
            return (
              <div key={item.key} className="cv-card">
                <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                    <strong className="t-body">{item.name}</strong>
                    {active ? (
                      <span className="code-chip panel-green">
                        <IconCheck size={12} />
                        Active
                      </span>
                    ) : (
                      <span className="code-chip neutral">{PROVENANCE_LABELS[item.provenance]}</span>
                    )}
                    {item.mondo ? <span className="code-chip neutral">{item.mondo}</span> : null}
                    {item.inheritance !== 'unknown' ? (
                      <span className="code-chip neutral">{INH_LABELS[item.inheritance]}</span>
                    ) : null}
                  </div>
                  <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      id={`btn-use-condition-suggestion-${idx}`}
                      type="button"
                      className="btn secondary sm"
                      onClick={() => onApplyCondition(item)}
                    >
                      Use condition
                    </button>
                    {item.mondo ? (
                      <button
                        id={`btn-use-mondo-suggestion-${idx}`}
                        type="button"
                        className="btn quiet sm"
                        onClick={() => onApplyMondo(item.mondo!, item.source)}
                      >
                        Use {item.mondo}
                      </button>
                    ) : null}
                    {item.inheritance !== 'unknown' ? (
                      <button
                        id={`btn-use-inh-suggestion-${idx}`}
                        type="button"
                        className="btn quiet sm"
                        onClick={() => onApplyInheritance(item.inheritance, item.source)}
                      >
                        Use {INH_LABELS[item.inheritance]}
                      </button>
                    ) : null}
                  </div>
                </div>
                <span className="t-caption">
                  Source: {item.source}
                  {item.validityLabel ? ` · Rated ${item.validityLabel} (gene decision stays manual)` : ''}
                </span>
              </div>
            );
          })}
        </div>
      ) : conditions.length > 0 ? (
        <p className="t-caption">No condition suggestions match “{query}”.</p>
      ) : null}

      {groupedInheritances.length > 0 ? (
        <div className="row" style={{ gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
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
              {INH_LABELS[group.inheritance]} · {group.sources.join(', ')}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
