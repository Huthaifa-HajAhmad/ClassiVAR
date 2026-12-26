import { identityDisplayName } from '../../lib/caseHelpers';
import type { VariantIdentity } from '../../lib/types';
import { IdentityDetailsGrid } from './IdentityDetailsGrid';

interface CandidateCardProps {
  index: number;
  identity: VariantIdentity;
  title: string;
  detail: string;
  source: string;
  fetchedOn: string;
  onConfirm: (identity: VariantIdentity, label: string) => void;
}

export function CandidateCard({ index, identity, title, detail, source, fetchedOn, onConfirm }: CandidateCardProps) {
  const label = identity.allele_id ?? title;
  const display = identityDisplayName(identity) ?? detail;
  const name = display === label ? label : `${display} · ${label}`;
  return (
    <div className="cv-card choice-card">
      <div className="row">
        <strong className="t-code">{display}</strong>
        <span className="code-chip neutral">{label}</span>
      </div>
      <button id={`btn-confirm-candidate-${index}`} type="button" className="btn secondary sm choice-action" onClick={() => onConfirm(identity, label)}>
        Confirm {name}
      </button>
      <div className="span-all stack">
        <IdentityDetailsGrid identity={identity} />
        <span className="t-caption">
          Source: {source} · Fetched {fetchedOn}
        </span>
      </div>
    </div>
  );
}
