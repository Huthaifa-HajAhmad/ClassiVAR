import { useEffect, useState } from 'react';
import { subscribeLookupCache } from '../../lib/api';
import { readCachedStepContext, subscribePrefetchState } from '../../lib/prefetch';
import type { VariantIdentity } from '../../lib/types';
import { IconExternalLink } from '../Icons';

interface IdentityDetailsGridProps {
  identity: VariantIdentity;
  showPrefetchStatus?: boolean;
}

export function IdentityDetailsGrid({ identity, showPrefetchStatus = false }: IdentityDetailsGridProps) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!showPrefetchStatus) return;
    const bump = () => setTick((n) => n + 1);
    const u1 = subscribeLookupCache(bump);
    const u2 = subscribePrefetchState(bump);
    return () => {
      u1();
      u2();
    };
  }, [showPrefetchStatus]);

  const transcript = identity.mane_select ?? identity.coding[0] ?? null;
  const extraCoding = (identity.coding ?? []).filter((c) => c !== transcript);
  const prefetch = showPrefetchStatus
    ? readCachedStepContext({
        format: 2,
        app_version: '1.0.0',
        saved_on: identity.checked_on,
        rule_set: { id: '', version: '' },
        variant: '',
        gene: identity.gene ?? '',
        gene_decision: 'not_decided',
        today: [],
        records: [],
        identity,
        condition: null,
      })
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div className="identity-grid">
        <div className="identity-cell">
          <span className="t-label">Transcript</span>
          <span className="t-code">{transcript ?? 'Not returned'}</span>
        </div>
        <div className="identity-cell">
          <span className="t-label">Protein</span>
          <span className="t-code">{identity.protein ?? 'Not returned'}</span>
        </div>
        <div className="identity-cell">
          <span className="t-label">GRCh38</span>
          <span className="t-code">{identity.grch38 ?? 'Not returned'}</span>
        </div>
        <div className="identity-cell">
          <span className="t-label">GRCh37</span>
          <span className="t-code">{identity.grch37 ?? 'Not returned'}</span>
        </div>
        {extraCoding.length > 0 ? (
          <div className="identity-cell" style={{ gridColumn: '1 / -1' }}>
            <span className="t-label">Other coding transcripts</span>
            <span className="t-code">{extraCoding.slice(0, 4).join(', ')}</span>
          </div>
        ) : null}
      </div>

      <div className="row" style={{ gap: '8px', flexWrap: 'wrap' }}>
        {identity.allele_id ? (
          <a
            className="inline-link t-code"
            href={`https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_caid?caid=${encodeURIComponent(identity.allele_id)}`}
            target="_blank"
            rel="noreferrer"
          >
            {identity.allele_id}
            <IconExternalLink size={12} />
          </a>
        ) : null}
        {identity.clinvar_variation !== null ? (
          <a
            className="inline-link t-code"
            href={`https://www.ncbi.nlm.nih.gov/clinvar/variation/${identity.clinvar_variation}/`}
            target="_blank"
            rel="noreferrer"
          >
            VCV{String(identity.clinvar_variation).padStart(9, '0')}
            <IconExternalLink size={12} />
          </a>
        ) : (
          <span className="code-chip neutral">No ClinVar VCV linked</span>
        )}
        {identity.dbsnp !== null ? (
          <a
            className="inline-link t-code"
            href={`https://www.ncbi.nlm.nih.gov/snp/rs${identity.dbsnp}`}
            target="_blank"
            rel="noreferrer"
          >
            rs{identity.dbsnp}
            <IconExternalLink size={12} />
          </a>
        ) : null}
        {identity.gene ? <span className="code-chip neutral">Gene: {identity.gene}</span> : null}
        {prefetch && prefetch.totalEligible > 0 ? (
          <span className="code-chip neutral" aria-live="polite">
            {prefetch.loadingCount > 0
              ? `Prefetching ${prefetch.loadingCount} source${prefetch.loadingCount === 1 ? '' : 's'}…`
              : `${prefetch.readyCount}/${prefetch.totalEligible} sources ready`}
          </span>
        ) : null}
      </div>
    </div>
  );
}
