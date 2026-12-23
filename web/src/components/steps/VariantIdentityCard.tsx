import type { VariantIdentity } from '../../lib/types';
import { IconCheck, IconTrash } from '../Icons';
import { IdentityDetailsGrid } from './IdentityDetailsGrid';

interface VariantIdentityCardProps {
  identity: VariantIdentity;
  currentGene: string;
  onUseGene: (gene: string) => void;
  onClear: () => void;
}

export function VariantIdentityCard({
  identity,
  currentGene,
  onUseGene,
  onClear,
}: VariantIdentityCardProps) {
  const geneDiffers =
    Boolean(identity.gene) &&
    currentGene.trim().toUpperCase() !== identity.gene!.trim().toUpperCase();

  return (
    <div className="section">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <span className="t-heading">Checked variant identity</span>
        <span className="code-chip panel-green">
          <IconCheck size={12} />
          Confirmed
        </span>
      </div>

      <div className="cv-card">
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <span className="t-label">
            {identity.mane_select ? 'Checked · MANE Select' : 'Checked · Allele Registry'}
          </span>
          <span className="t-caption">
            {identity.checked_with} · {identity.checked_on}
          </span>
        </div>

        <IdentityDetailsGrid identity={identity} showPrefetchStatus />

        {geneDiffers && identity.gene ? (
          <div className="notice confirm" role="status">
            <div className="notice-row">
              <span>
                Suggested gene from checked identity: <strong>{identity.gene}</strong> (current
                case gene is <strong>{currentGene || 'blank'}</strong>; explicit edit preserved).
              </span>
              <button
                id="btn-use-identity-gene"
                type="button"
                className="btn secondary sm"
                onClick={() => onUseGene(identity.gene!)}
              >
                Use gene {identity.gene}
              </button>
            </div>
          </div>
        ) : null}

        <div className="row" style={{ justifyContent: 'flex-end' }}>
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
