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

function RecentVariants({
  idPrefix,
  variants,
  onSelect,
}: {
  idPrefix: string;
  variants: RecentVariant[];
  onSelect: (item: RecentVariant) => void;
}) {
  const [filterQuery, setFilterQuery] = useState('');
  const shown = filterSuggestions(variants, filterQuery, (v) => `${v.value} ${v.gene ?? ''} ${v.build ?? ''}`);

  return (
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
        {shown.map((item, idx) => (
          <button
            key={`${item.value}-${item.build ?? ''}-${idx}`}
            id={`btn-recent-variant-${idx}`}
            type="button"
            className="btn secondary sm"
            onClick={() => onSelect(item)}
          >
            {item.value}
            {item.build ? ` (${item.build})` : ''}
          </button>
        ))}
      </div>
    </div>
  );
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
  return (
    <div className="recent-inline">
      <div className="row between">
        <label htmlFor={`opt-in-recent-${idPrefix}`} className="row clickable">
          <input
            id={`opt-in-recent-${idPrefix}`}
            type="checkbox"
            aria-describedby={`recent-help-${idPrefix}`}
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

      <span id={`recent-help-${idPrefix}`} className="t-caption">
        Off by default. When on, variant, gene and condition names you enter are kept in this browser on this
        device. Nothing is sent.
      </span>

      {enabled && variants && variants.length > 0 && onSelectVariant ? (
        <RecentVariants idPrefix={idPrefix} variants={variants} onSelect={onSelectVariant} />
      ) : null}
    </div>
  );
}
