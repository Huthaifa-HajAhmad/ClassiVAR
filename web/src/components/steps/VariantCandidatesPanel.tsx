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

type Candidate = LookupItem & { identity: VariantIdentity };

/** Everything a curator may search an allele by. */
function searchText({ title, detail, identity }: Candidate): string {
  const { allele_id, gene, mane_select, protein, grch38, grch37, coding } = identity;
  const names = [allele_id, gene, mane_select, protein, grch38, grch37].map((name) => name ?? '');
  return [title, detail, ...names, ...coding].join(' ');
}

function ChoiceFilter({ query, onChange }: { query: string; onChange: (query: string) => void }) {
  return (
    <div className="field-stack">
      <label htmlFor="variant-choice-filter" className="t-label">
        Filter choices
      </label>
      <input
        id="variant-choice-filter"
        className="input"
        type="search"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search allele ID, transcript, protein, gene, or coordinate"
        aria-label="Filter variant choices"
      />
    </div>
  );
}

/** Real changes first; alleles that change nothing stay in a closed section. */
function ChoiceList({ candidates, query, source, fetchedOn, onConfirm }: Omit<VariantCandidatesPanelProps, 'items'> & {
  candidates: Candidate[];
  query: string;
}) {
  const filtered = filterSuggestions(candidates, query, searchText);
  const changed = filtered.filter((item) => !isUnchangedAllele(item.identity));
  const unchanged = filtered.filter((item) => isUnchangedAllele(item.identity));
  const card = ({ identity, title, detail }: Candidate, index: number) => (
    <CandidateCard key={`${identity.allele_id ?? title}-${index}`} index={index} identity={identity} title={title} detail={detail} source={source} fetchedOn={fetchedOn} onConfirm={onConfirm} />
  );

  return (
    <div className="stack">
      {filtered.length === 0 ? <p className="t-caption">No retrieved alleles match “{query}”.</p> : null}
      {changed.map(card)}
      {unchanged.length > 0 ? (
        // A search that only finds unchanged alleles opens the section, so the match is not out of sight.
        <details className="unchanged-alleles" open={query.trim() && changed.length === 0 ? true : undefined}>
          <summary className="t-label">No change from the reference ({unchanged.length})</summary>
          <div className="stack">{unchanged.map((item, i) => card(item, changed.length + i))}</div>
        </details>
      ) : null}
    </div>
  );
}

export function VariantCandidatesPanel({ items, ...answer }: VariantCandidatesPanelProps) {
  const [query, setQuery] = useState('');
  const candidates = items.filter((item): item is Candidate => Boolean(item.identity));
  if (candidates.length <= 1) return null;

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

      <ChoiceFilter query={query} onChange={setQuery} />
      <ChoiceList {...answer} candidates={candidates} query={query} />
    </div>
  );
}
