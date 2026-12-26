import type { ConditionEntry } from '../../hooks/useConditionEntry';
import { MAX_CONDITION_CHARS, MAX_GENE_SYMBOL_CHARS } from '../../lib/caseHelpers';
import { INHERITANCE_LABELS, PROVENANCE_LABELS } from '../../lib/intake';
import type { Inheritance } from '../../lib/types';
import { AreaStatus } from './AreaStatus';
import { GeneLinkQuestion } from './GeneLinkQuestion';

const INHERITANCE_OPTIONS = Object.entries(INHERITANCE_LABELS) as [Inheritance, string][];

function GeneField({ entry }: { entry: ConditionEntry }) {
  return (
    <div className="field-grid-2">
      <div className="field-stack">
        <label htmlFor="gene-symbol-input" className="t-label">
          Gene symbol
        </label>
        <input
          id="gene-symbol-input"
          className="input t-code"
          type="text"
          value={entry.caseFile.gene}
          onChange={(e) => entry.typeGene(e.target.value)}
          onBlur={(e) => entry.finishGene(e.target.value)}
          placeholder="e.g. RYR1"
          aria-label="Gene symbol"
          maxLength={MAX_GENE_SYMBOL_CHARS}
        />
      </div>
    </div>
  );
}

function GeneSuggestions({ entry }: { entry: ConditionEntry }) {
  const current = entry.caseFile.gene.trim().toUpperCase();
  const others = entry.geneSuggestions.filter((g) => g.symbol !== current);
  if (others.length === 0) return null;
  return (
    <div className="row">
      <span className="t-caption">Suggested gene:</span>
      {others.map((g, idx) => (
        <button
          key={`${g.symbol}-${idx}`}
          id={`btn-use-gene-suggestion-${idx}`}
          type="button"
          className="btn secondary sm"
          onClick={() => entry.applyGene(g.symbol, g.source)}
        >
          Use gene {g.symbol} · {PROVENANCE_LABELS[g.provenance]} ({g.source})
        </button>
      ))}
    </div>
  );
}

function ConditionFields({ entry }: { entry: ConditionEntry }) {
  return (
    <div className="field-grid-2">
      <div className="field-stack">
        <label htmlFor="condition-name-input" className="t-label">
          Condition name
        </label>
        <input
          id="condition-name-input"
          className="input"
          type="text"
          value={entry.caseFile.condition?.name ?? ''}
          onChange={(e) => entry.editCondition({ name: e.target.value })}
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
          value={entry.mondo.text}
          onChange={(e) => entry.editCondition({ mondo: e.target.value })}
          placeholder="MONDO:0100150"
          aria-label="MONDO condition identifier"
          aria-invalid={entry.mondo.isInvalid || undefined}
        />
        <span className="t-caption">MONDO is a standard id for a disease name.</span>
      </div>
    </div>
  );
}

function InheritanceChoice({ entry }: { entry: ConditionEntry }) {
  const inheritance = entry.caseFile.condition?.inheritance ?? 'unknown';
  return (
    <div className="field-stack">
      <span className="t-label">Inheritance</span>
      <div className="seg" role="group" aria-label="Mode of inheritance">
        {INHERITANCE_OPTIONS.map(([value, label]) => (
          <button key={value} id={`btn-inh-${value}`} type="button" aria-pressed={inheritance === value} onClick={() => entry.editCondition({ inheritance: value })}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ConditionFieldsSection({ entry }: { entry: ConditionEntry }) {
  return (
    <>
      <h2 className="t-heading">Case condition &amp; gene</h2>
      <GeneField entry={entry} />
      <GeneSuggestions entry={entry} />
      <AreaStatus area="gene" status={entry.status} />
      <ConditionFields entry={entry} />
      {entry.mondo.isInvalid ? (
        <div className="notice warning" role="alert">
          MONDO IDs must match <code>MONDO:</code> followed by 7 digits (for example,{' '}
          <code>MONDO:0100150</code>). Incomplete IDs are not saved.
        </div>
      ) : null}
      <AreaStatus area="condition" status={entry.status} />
      <InheritanceChoice entry={entry} />
      <GeneLinkQuestion decision={entry.caseFile.gene_decision} onChange={entry.decideGeneLink} />
    </>
  );
}
