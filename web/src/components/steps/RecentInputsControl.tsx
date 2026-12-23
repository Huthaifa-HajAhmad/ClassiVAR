import { useState } from 'react';
import { filterSuggestions } from '../../lib/intake';
import type { RecentVariant } from '../../lib/recentInputs';
import { IconTrash } from '../Icons';

interface RecentInputsControlProps {
  idPrefix: string;
  enabled: boolean;
  hasItems: boolean;
  onToggle: (enabled: boolean) => void;
  onClear: () => void;
  variants?: RecentVariant[];
  onSelectVariant?: (item: RecentVariant) => void;
}

export function RecentInputsControl({
  idPrefix,
  enabled,
  hasItems,
  onToggle,
  onClear,
  variants,
  onSelectVariant,
}: RecentInputsControlProps) {
  const [filterQuery, setFilterQuery] = useState('');
  const filteredVariants = variants
    ? filterSuggestions(variants, filterQuery, (v) => `${v.value} ${v.gene ?? ''} ${v.build ?? ''}`)
    : [];

  return (
    <div className="recent-inline">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <label htmlFor={`opt-in-recent-${idPrefix}`} className="row" style={{ cursor: 'pointer' }}>
          <input
            id={`opt-in-recent-${idPrefix}`}
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
          />
          <span className="t-caption">Save recent inputs on this browser (opt-in)</span>
        </label>
        {enabled && hasItems ? (
          <button
            id={`btn-clear-recent-${idPrefix}`}
            type="button"
            className="btn quiet sm"
            onClick={onClear}
          >
            <IconTrash size={13} />
            Clear recent inputs
          </button>
        ) : null}
      </div>

      {enabled && variants && variants.length > 0 && onSelectVariant ? (
        <div className="cv-sunken">
          <input
            id={`recent-filter-${idPrefix}`}
            className="input"
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter recent variants"
            aria-label="Filter recent variants"
          />
          <div className="row">
            {filteredVariants.map((item, idx) => (
              <button
                key={`${item.value}-${item.build ?? ''}-${idx}`}
                id={`btn-recent-variant-${idx}`}
                type="button"
                className="btn secondary sm"
                onClick={() => onSelectVariant(item)}
              >
                {item.value}
                {item.build ? ` (${item.build})` : ''}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
