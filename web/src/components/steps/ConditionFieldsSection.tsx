import { MAX_CONDITION_CHARS, MAX_GENE_SYMBOL_CHARS } from '../../lib/caseHelpers';
import { PROVENANCE_LABELS, type GeneSuggestion } from '../../lib/intake';
import type { GeneDecision, Inheritance } from '../../lib/types';

const INHERITANCE_OPTIONS: readonly { value: Inheritance; short: string; label: string }[] = [
  { value: 'autosomal_dominant', short: 'AD', label: 'Autosomal dominant' },
  { value: 'autosomal_recessive', short: 'AR', label: 'Autosomal recessive' },
  { value: 'x_linked', short: 'XL', label: 'X-linked' },
  { value: 'semidominant', short: 'SD', label: 'Semidominant' },
  { value: 'mitochondrial', short: 'MT', label: 'Mitochondrial' },
  { value: 'unknown', short: 'Unknown', label: 'Unknown' },
];

const GENE_LINK_OPTIONS: readonly { value: GeneDecision; label: string }[] = [
  { value: 'established', label: 'Established' },
  { value: 'not_established', label: 'Doubtful' },
  { value: 'not_decided', label: 'Not decided' },
];

interface ConditionFieldsSectionProps {
  conditionName: string;
  mondoValue: string;
  mondoInvalid: boolean;
  inheritance: Inheritance;
  gene: string;
  geneDecision: GeneDecision;
  geneSuggestions: GeneSuggestion[];
  onUpdate: (patch: { name?: string; mondo?: string; inheritance?: Inheritance }) => void;
  onGeneChange: (raw: string, note?: string, recordNow?: boolean) => void;
  onGeneCommit: (raw: string) => void;
  onGeneDecisionChange: (decision: GeneDecision) => void;
}

export function ConditionFieldsSection({
  conditionName,
  mondoValue,
  mondoInvalid,
  inheritance,
  gene,
  geneDecision,
  geneSuggestions,
  onUpdate,
  onGeneChange,
  onGeneCommit,
  onGeneDecisionChange,
}: ConditionFieldsSectionProps) {
  const cleanGene = gene.trim().toUpperCase();
  const visibleGeneSuggestions = geneSuggestions.filter((g) => g.symbol !== cleanGene);

  return (
    <>
      <h2 className="t-heading">Case condition &amp; gene</h2>

      <div className="field-grid-2">
        <div className="field-stack">
          <label htmlFor="gene-symbol-input" className="t-label">
            Gene symbol
          </label>
          <input
            id="gene-symbol-input"
            className="input t-code"
            type="text"
            value={gene}
            onChange={(e) => onGeneChange(e.target.value)}
            onBlur={(e) => onGeneCommit(e.target.value)}
            placeholder="e.g. RYR1"
            aria-label="Gene symbol"
            maxLength={MAX_GENE_SYMBOL_CHARS}
          />
        </div>

        <div className="field-stack">
          <span className="t-label">Gene causes condition?</span>
          <div className="seg" role="group" aria-label="Gene-condition validity decision">
            {GENE_LINK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                id={`btn-gene-link-${opt.value}`}
                type="button"
                aria-pressed={geneDecision === opt.value}
                onClick={() => onGeneDecisionChange(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visibleGeneSuggestions.length > 0 ? (
        <div className="row" style={{ gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="t-caption">Suggested gene:</span>
          {visibleGeneSuggestions.map((g, idx) => (
            <button
              key={`${g.symbol}-${idx}`}
              id={`btn-use-gene-suggestion-${idx}`}
              type="button"
              className="btn secondary sm"
              onClick={() => onGeneChange(g.symbol, `Gene set to ${g.symbol} from ${g.source}.`, true)}
            >
              Use gene {g.symbol} · {PROVENANCE_LABELS[g.provenance]} ({g.source})
            </button>
          ))}
        </div>
      ) : null}

      {geneDecision === 'not_established' ? (
        <div className="notice warning" role="note">
          Gene–disease validity is marked doubtful. Under ClassiVAR rules, a pathogenic class is
          capped at Uncertain significance (VUS) without changing the underlying points.
        </div>
      ) : null}

      <div className="field-grid-2">
        <div className="field-stack">
          <label htmlFor="condition-name-input" className="t-label">
            Condition name
          </label>
          <input
            id="condition-name-input"
            className="input"
            type="text"
            value={conditionName}
            onChange={(e) => onUpdate({ name: e.target.value })}
            placeholder="e.g. RYR1-related myopathy"
            aria-label="Condition name"
            maxLength={MAX_CONDITION_CHARS}
          />
        </div>

        <div className="field-stack">
          <label htmlFor="condition-mondo-input" className="t-label">
            MONDO ID (optional)
          </label>
          <input
            id="condition-mondo-input"
            className="input t-code"
            type="text"
            value={mondoValue}
            onChange={(e) => onUpdate({ mondo: e.target.value })}
            placeholder="MONDO:0100150"
            aria-label="MONDO condition identifier"
            aria-invalid={mondoInvalid || undefined}
          />
        </div>
      </div>

      {mondoInvalid ? (
        <div className="notice warning" role="alert">
          MONDO IDs must match <code>MONDO:</code> followed by 7 digits (for example,{' '}
          <code>MONDO:0100150</code>). Incomplete IDs are not saved.
        </div>
      ) : null}

      <div className="field-stack">
        <span className="t-label">Inheritance</span>
        <div className="seg" role="group" aria-label="Mode of inheritance">
          {INHERITANCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              id={`btn-inh-${opt.value}`}
              type="button"
              aria-pressed={inheritance === opt.value}
              aria-label={opt.label}
              onClick={() => onUpdate({ inheritance: opt.value })}
            >
              {opt.short}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
