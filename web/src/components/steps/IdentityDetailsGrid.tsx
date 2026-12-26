import type { ReactNode } from 'react';
import { useSourceUpdates } from '../../hooks/useSourceUpdates';
import { readCachedStepContext } from '../../lib/prefetch';
import type { VariantIdentity } from '../../lib/types';
import { IconExternalLink } from '../Icons';

function IdentityCell({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="identity-cell">
      <span className="t-label">{label}</span>
      <span className="t-code">{value ?? 'Not returned'}</span>
    </div>
  );
}

function OtherTranscripts({ transcripts }: { transcripts: string[] }) {
  if (transcripts.length === 0) return null;
  return (
    <div className="identity-cell span-all">
      <span className="t-label">Other coding transcripts</span>
      <span className="t-code">{transcripts.slice(0, 4).join(', ')}</span>
    </div>
  );
}

function DatabaseLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="inline-link t-code" href={href} target="_blank" rel="noreferrer">
      {children}
      <IconExternalLink size={12} />
    </a>
  );
}

/** The records of this variant in the public databases that number them. */
function DatabaseLinks({ identity: { allele_id, clinvar_variation, dbsnp } }: { identity: VariantIdentity }) {
  return (
    <>
      {allele_id ? (
        <DatabaseLink
          href={`https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_caid?caid=${encodeURIComponent(allele_id)}`}
        >
          {allele_id}
        </DatabaseLink>
      ) : null}
      {clinvar_variation !== null ? (
        <DatabaseLink href={`https://www.ncbi.nlm.nih.gov/clinvar/variation/${clinvar_variation}/`}>
          VCV{String(clinvar_variation).padStart(9, '0')}
        </DatabaseLink>
      ) : (
        <span className="code-chip words neutral">No ClinVar VCV linked</span>
      )}
      {dbsnp !== null ? (
        <DatabaseLink href={`https://www.ncbi.nlm.nih.gov/snp/rs${dbsnp}`}>rs{dbsnp}</DatabaseLink>
      ) : null}
    </>
  );
}

/** How many public sources already answered for this variant and its gene. */
function SourcesReady({ identity }: { identity: VariantIdentity }) {
  useSourceUpdates();
  const { totalEligible, loadingCount, readyCount } = readCachedStepContext({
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
  });
  if (totalEligible === 0) return null;
  return (
    <span className="code-chip words neutral" aria-live="polite">
      {loadingCount > 0
        ? `Looking up ${loadingCount} source${loadingCount === 1 ? '' : 's'}…`
        : `${readyCount}/${totalEligible} sources ready`}
    </span>
  );
}

interface IdentityDetailsGridProps {
  identity: VariantIdentity;
  showPrefetchStatus?: boolean;
}

export function IdentityDetailsGrid({ identity, showPrefetchStatus = false }: IdentityDetailsGridProps) {
  const transcript = identity.mane_select ?? identity.coding[0];
  return (
    <div className="stack">
      <div className="identity-grid">
        <IdentityCell label="Transcript" value={transcript} />
        <IdentityCell label="Protein" value={identity.protein} />
        <IdentityCell label="GRCh38" value={identity.grch38} />
        <IdentityCell label="GRCh37" value={identity.grch37} />
        <OtherTranscripts transcripts={identity.coding.filter((c) => c !== transcript)} />
      </div>

      <div className="row">
        <DatabaseLinks identity={identity} />
        {identity.gene ? <span className="code-chip words neutral">Gene: {identity.gene}</span> : null}
        {showPrefetchStatus ? <SourcesReady identity={identity} /> : null}
      </div>
    </div>
  );
}
