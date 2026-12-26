import type { VariantIdentity } from '../../lib/types';
import { IconCheck, IconTrash } from '../Icons';
import { IdentityDetailsGrid } from './IdentityDetailsGrid';

interface VariantIdentityCardProps {
  identity: VariantIdentity;
  currentGene: string;
  onUseGene: (gene: string) => void;
  onClear: () => void;
}

/** Offers the gene of the checked identity when the case names another one. */
function OtherGeneNotice({ gene, currentGene, onUseGene }: {
  gene: string;
  currentGene: string;
  onUseGene: (gene: string) => void;
}) {
  if (currentGene.trim().toUpperCase() === gene.trim().toUpperCase()) return null;
  return (
    <div className="notice confirm" role="status">
      <div className="notice-row">
        <span>
          Suggested gene from checked identity: <strong>{gene}</strong> (current
          case gene is <strong>{currentGene || 'blank'}</strong>; explicit edit preserved).
        </span>
        <button id="btn-use-identity-gene" type="button" className="btn secondary sm" onClick={() => onUseGene(gene)}>
          Use gene {gene}
        </button>
      </div>
    </div>
  );
}

export function VariantIdentityCard({
  identity,
  currentGene,
  onUseGene,
  onClear,
}: VariantIdentityCardProps) {
  return (
    <div className="section">
      <div className="row between">
        <span className="t-heading">Checked variant identity</span>
        <span className="code-chip words panel-green">
          <IconCheck size={12} />
          Confirmed
        </span>
      </div>

      <div className="cv-card">
        <div className="row between">
          <span className="t-label">
            {identity.mane_select ? 'Checked · MANE Select' : 'Checked · Allele Registry'}
          </span>
          <span className="t-caption">
            {identity.checked_with} · {identity.checked_on}
          </span>
        </div>

        <IdentityDetailsGrid identity={identity} showPrefetchStatus />

        {identity.gene ? <OtherGeneNotice gene={identity.gene} currentGene={currentGene} onUseGene={onUseGene} /> : null}

        <div className="row end">
          <button
            id="btn-clear-identity"
            type="button"
            className="btn quiet sm"
            onClick={onClear}
          >
            <IconTrash size={14} />
            Clear checked identity
          </button>
        </div>
      </div>
    </div>
  );
}
