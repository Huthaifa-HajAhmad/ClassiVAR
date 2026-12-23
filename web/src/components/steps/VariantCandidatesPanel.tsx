import { useState } from 'react';
import { identityDisplayName } from '../../lib/caseHelpers';
import { filterSuggestions } from '../../lib/intake';
import type { LookupItem, VariantIdentity } from '../../lib/types';
import { IdentityDetailsGrid } from './IdentityDetailsGrid';

interface VariantCandidatesPanelProps {
  source: string;
  fetchedOn: string;
  items: LookupItem[];
  onConfirm: (identity: VariantIdentity, label: string) => void;
}

export function VariantCandidatesPanel({
  source,
  fetchedOn,
  items,
  onConfirm,
}: VariantCandidatesPanelProps) {
  const [filterQuery, setFilterQuery] = useState('');
  const candidates = items.filter((item): item is LookupItem & { identity: VariantIdentity } =>
    Boolean(item.identity),
  );
  if (candidates.length <= 1) return null;

  const filtered = filterSuggestions(candidates, filterQuery, (item) => {
    const id = item.identity;
    return [
      item.title,
      item.detail,
      id.allele_id ?? '',
      id.gene ?? '',
      id.mane_select ?? '',
      id.protein ?? '',
      id.grch38 ?? '',
      id.grch37 ?? '',
      ...(id.coding ?? []),
    ].join(' ');
  });

  return (
    <div className="section">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="t-heading">Retrieved allele choices ({candidates.length})</span>
        <span className="code-chip neutral">Retrieved</span>
      </div>

      <div className="notice warning" role="status">
        <strong>Multiple matching alleles retrieved — choose one explicitly.</strong>
        <span>
          ClassiVAR never chooses among ambiguous matches automatically. Compare transcript,
          protein, and build coordinates below.
        </span>
      </div>

      <div className="field">
        <label htmlFor="variant-choice-filter" className="t-label">
          Filter choices
        </label>
        <input
          id="variant-choice-filter"
          className="input"
          type="search"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="Search allele ID, transcript, protein, gene, or coordinate"
          aria-label="Filter variant choices"
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {filtered.length === 0 ? (
          <p className="t-caption">No retrieved alleles match “{filterQuery}”.</p>
        ) : (
          filtered.map((item, idx) => {
            const id = item.identity;
            const label = id.allele_id ?? item.title;
            const display = identityDisplayName(id) ?? item.detail;
            return (
              <div key={`${label}-${idx}`} className="cv-card">
                <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                    <strong className="t-body">{display}</strong>
                    <span className="code-chip neutral">{label}</span>
                  </div>
                  <button
                    id={`btn-confirm-candidate-${idx}`}
                    type="button"
                    className="btn secondary sm"
                    onClick={() => onConfirm(id, label)}
                  >
                    Confirm {label}
                  </button>
                </div>
                <IdentityDetailsGrid identity={id} />
                <span className="t-caption">
                  Source: {source} · Fetched {fetchedOn}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
