import { useState } from 'react';
import { filterSuggestions } from '../../lib/intake';
import type { LookupItem, VariantIdentity } from '../../lib/types';
import { isUnchangedAllele } from '../../lib/variantNotation';
import { CandidateCard } from './CandidateCard';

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
  const changed = filtered.filter((item) => !isUnchangedAllele(item.identity));
  const unchanged = filtered.filter((item) => isUnchangedAllele(item.identity));
  const card = (item: (typeof filtered)[number], index: number) => (
    <CandidateCard key={`${item.identity.allele_id ?? item.title}-${index}`} index={index} identity={item.identity} title={item.title} detail={item.detail} source={source} fetchedOn={fetchedOn} onConfirm={onConfirm} />
  );

  return (
    <div className="section">
      <div className="row between">
        <span className="t-heading">Retrieved allele choices ({candidates.length})</span>
        <span className="code-chip words neutral">Retrieved</span>
      </div>

      <div className="notice warning" role="status">
        <strong>Multiple matching alleles retrieved — choose one explicitly.</strong>
        <span>
          ClassiVAR never chooses among ambiguous matches automatically. Compare transcript,
          protein, and build coordinates below.
        </span>
      </div>

      <div className="field-stack">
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

      <div className="stack">
        {filtered.length === 0 ? <p className="t-caption">No retrieved alleles match “{filterQuery}”.</p> : null}
        {changed.map(card)}
        {unchanged.length > 0 ? (
          // A search that only finds unchanged alleles opens the section, so the match is not out of sight.
          <details className="unchanged-alleles" open={filterQuery.trim() && changed.length === 0 ? true : undefined}>
            <summary className="t-label">No change from the reference ({unchanged.length})</summary>
            <div className="stack">{unchanged.map((item, i) => card(item, changed.length + i))}</div>
          </details>
        ) : null}
      </div>
    </div>
  );
}
