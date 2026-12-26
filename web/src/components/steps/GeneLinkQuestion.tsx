import type { GeneDecision } from '../../lib/types';

const OPTIONS: readonly { value: GeneDecision; label: string }[] = [
  { value: 'established', label: 'Established' },
  { value: 'not_established', label: 'Doubtful' },
  { value: 'not_decided', label: 'Not decided' },
];

interface GeneLinkQuestionProps {
  decision: GeneDecision;
  onChange: (decision: GeneDecision) => void;
}

export function GeneLinkQuestion({ decision, onChange }: GeneLinkQuestionProps) {
  const open = decision === 'not_decided';
  const answer = OPTIONS.find((option) => option.value === decision)?.label;
  return (
    <section className={open ? 'cv-card gene-question open' : 'cv-card gene-question'} aria-labelledby="gene-question-title">
      <div className="row between">
        <h3 className="t-heading" id="gene-question-title">Does this gene cause this condition?</h3>
        {open ? <span className="code-chip words neutral">Still open</span> : null}
      </div>
      <span className={decision === 'not_established' ? 'notice warning' : 't-body'}>{`Current answer: ${answer}`}</span>
      <div className="seg" role="group" aria-label="Gene-condition validity decision">
        {OPTIONS.map((option) => (
          <button key={option.value} id={`btn-gene-link-${option.value}`} type="button" aria-pressed={decision === option.value} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      <p className="t-caption">
        Established and Not decided leave the class as the points give it. Doubtful holds a pathogenic class at Uncertain
        significance (VUS); the points do not change.
      </p>
    </section>
  );
}
