import { MAX_CONDITION_CHARS, MAX_GENE_SYMBOL_CHARS } from '../../lib/caseHelpers';
import { INHERITANCE_LABELS, PROVENANCE_LABELS, type GeneSuggestion } from '../../lib/intake';
import type { GeneDecision, Inheritance } from '../../lib/types';
import { AreaStatus, type AreaStatusText } from './AreaStatus';
import { GeneLinkQuestion } from './GeneLinkQuestion';

const INHERITANCE_OPTIONS = Object.entries(INHERITANCE_LABELS) as [Inheritance, string][];

interface ConditionFieldsSectionProps {
  conditionName: string;
  mondoValue: string;
  mondoInvalid: boolean;
  inheritance: Inheritance;
  gene: string;
  geneDecision: GeneDecision;
  geneSuggestions: GeneSuggestion[];
  status: AreaStatusText | null;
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
  status,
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
      </div>

      {visibleGeneSuggestions.length > 0 ? (
        <div className="row">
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

      <AreaStatus area="gene" status={status} />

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
          <span className="t-caption">MONDO is a standard id for a disease name.</span>
        </div>
      </div>

      {mondoInvalid ? (
        <div className="notice warning" role="alert">
          MONDO IDs must match <code>MONDO:</code> followed by 7 digits (for example,{' '}
          <code>MONDO:0100150</code>). Incomplete IDs are not saved.
        </div>
      ) : null}

      <AreaStatus area="condition" status={status} />

      <div className="field-stack">
        <span className="t-label">Inheritance</span>
        <div className="seg" role="group" aria-label="Mode of inheritance">
          {INHERITANCE_OPTIONS.map(([value, label]) => (
            <button key={value} id={`btn-inh-${value}`} type="button" aria-pressed={inheritance === value} onClick={() => onUpdate({ inheritance: value })}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <GeneLinkQuestion decision={geneDecision} onChange={onGeneDecisionChange} />
    </>
  );
}
