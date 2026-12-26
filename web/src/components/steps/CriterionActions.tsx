import type { ReviewDecision } from '../../lib/types';

interface CriterionActionsProps {
  code: string;
  applied: boolean;
  discouraged: boolean;
  decision?: ReviewDecision;
  expanded: boolean;
  onExpand: (next: boolean) => void;
  onRemove: (code: string) => void;
  onDecision: (code: string, decision: ReviewDecision | null) => void;
}

function DecisionButton({
  id,
  value,
  label,
  undoLabel,
  code,
  decision,
  onDecision,
}: Pick<CriterionActionsProps, 'code' | 'decision' | 'onDecision'> & {
  id: string;
  value: ReviewDecision;
  label: string;
  undoLabel: string;
}) {
  const active = decision === value;
  return (
    <button
      id={id}
      type="button"
      className="btn quiet sm"
      aria-pressed={active}
      aria-label={active ? undoLabel : undefined}
      onClick={() => onDecision(code, active ? null : value)}
    >
      {active ? 'Undo' : label}
    </button>
  );
}

function AppliedActions({ code, onExpand, onRemove }: CriterionActionsProps) {
  return (
    <>
      <button
        id={`btn-edit-${code}`}
        type="button"
        className="btn quiet sm"
        onClick={() => onExpand(true)}
        aria-label={`Change ${code}`}
      >
        Change
      </button>
      <button
        id={`btn-remove-${code}`}
        type="button"
        className="btn quiet sm"
        onClick={() => onRemove(code)}
        aria-label={`Remove ${code}`}
      >
        Remove
      </button>
    </>
  );
}

function OpenActions({ code, discouraged, decision, expanded, onExpand, onDecision }: CriterionActionsProps) {
  // A reference-only criterion is not part of the review; a decision saved for it can still be undone.
  const decidable = !discouraged || decision !== undefined;
  return (
    <>
      {decidable ? (
        <>
          <DecisionButton
            id={`btn-dna-${code}`}
            value="does_not_apply"
            label="Does not apply"
            undoLabel="Undo: does not apply"
            code={code}
            decision={decision}
            onDecision={onDecision}
          />
          <DecisionButton
            id={`btn-defer-${code}`}
            value="deferred"
            label="Defer"
            undoLabel="Undo: deferred"
            code={code}
            decision={decision}
            onDecision={onDecision}
          />
        </>
      ) : null}
      <button
        id={`btn-review-${code}`}
        type="button"
        className="btn secondary sm"
        aria-expanded={expanded}
        aria-label={discouraged ? `Read ${code}` : undefined}
        onClick={() => onExpand(!expanded)}
      >
        {discouraged ? 'Read' : 'Review'}
      </button>
    </>
  );
}

export function CriterionActions(props: CriterionActionsProps) {
  return (
    <div className="row end crit-actions">
      {props.applied ? <AppliedActions {...props} /> : <OpenActions {...props} />}
    </div>
  );
}
