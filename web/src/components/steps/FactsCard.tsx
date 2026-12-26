import { safeSourceUrl } from '../../lib/criteria';
import type { VariantIdentity } from '../../lib/types';
import type { RuleFact, RuleHint, RuleSource } from '../../reviewEngine';

function answerLabel(answer: string): string {
  const first = answer[0];
  return first ? first.toUpperCase() + answer.slice(1) : answer;
}

function factsSummary(facts: RuleFact[], answers: Record<string, string>): string {
  const parts: string[] = [];
  for (const fact of facts) {
    const answer = answers[fact.id];
    if (!answer || !fact.answers.includes(answer)) continue;
    const label = fact.id.replace(/-/g, ' ');
    const first = label[0];
    const titled = first ? `${first.toUpperCase()}${label.slice(1)}` : label;
    parts.push(`${titled}: ${answerLabel(answer)}`);
  }
  return parts.length > 0
    ? parts.join(' · ')
    : 'Optional. Your answers add hints to the steps below; they are never counted.';
}

function FactQuestion({
  fact,
  chosen,
  onSetFact,
}: {
  fact: RuleFact;
  chosen: string | undefined;
  onSetFact: (factId: string, answer: string | null) => void;
}) {
  return (
    <div className="stack">
      <span className="t-body strong">{fact.question}</span>
      <div className="seg" role="group" aria-label={fact.question}>
        {fact.answers.map((answer, idx) => (
          <button
            key={answer}
            id={`btn-fact-${fact.id}-${idx}`}
            type="button"
            aria-pressed={chosen === answer}
            aria-label={`${fact.question}: ${answerLabel(answer)}`}
            onClick={() => onSetFact(fact.id, chosen === answer ? null : answer)}
          >
            {answerLabel(answer)}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProteinName({ name }: { name: string | null | undefined }) {
  if (!name) return null;
  // "NP_000531.2:p.Arg2452Trp" reads as "p.Arg2452Trp".
  return <p className="t-caption">The checked protein name is {name.split(':').pop()}.</p>;
}

interface FactsCardProps {
  /** The checked variant, whose protein name is shown beside the questions. It answers none of them. */
  identity?: VariantIdentity | null;
  facts: RuleFact[];
  answers: Record<string, string>;
  open: boolean;
  onToggleOpen: () => void;
  onSetFact: (factId: string, answer: string | null) => void;
}

export function FactsCard({ facts, answers, open, onToggleOpen, onSetFact, identity }: FactsCardProps) {
  if (facts.length === 0) return null;
  const hasAny = facts.some((f) => {
    const answer = answers[f.id];
    return Boolean(answer && f.answers.includes(answer));
  });
  const toggleLabel = open ? 'Hide' : hasAny ? 'Edit' : 'Answer';

  return (
    <section
      className="cv-card"
      aria-label="Optional variant context facts"
    >
      <div className="split">
        <div className="stack-1">
          <strong className="t-label">Variant type and splicing</strong>
          {open ? null : <span className="t-caption">{factsSummary(facts, answers)}</span>}
        </div>
        <button
          id="btn-facts-toggle"
          type="button"
          className="btn quiet sm"
          aria-expanded={open}
          aria-label={
            open
              ? 'Hide optional variant context questions'
              : 'Answer optional variant context questions'
          }
          onClick={onToggleOpen}
        >
          {toggleLabel}
        </button>
      </div>

      {open ? (
        <div className="stack-3">
          <p className="t-caption">
            Optional. Answers add hints to the steps below; they never apply, exclude or score
            criteria.
          </p>
          <ProteinName name={identity?.protein} />
          {facts.map((fact) => (
            <FactQuestion key={fact.id} fact={fact} chosen={answers[fact.id]} onSetFact={onSetFact} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

interface StepHintsCardProps {
  hints: RuleHint[];
  sources: RuleSource[];
}

export function StepHintsCard({ hints, sources }: StepHintsCardProps) {
  if (hints.length === 0) return null;
  const byId = new Map(sources.map((s) => [s.id, s]));

  return (
    <section
      className="cv-card"
      aria-label="Sourced hints for this step"
    >
      <strong className="t-label">Hints · guidance only (does not score)</strong>
      {hints.map((hint) => {
        const src = byId.get(hint.source);
        const url = safeSourceUrl(src?.url);
        return (
          <div
            key={`${hint.fact}:${hint.answer}`}
            className="stack-1"
          >
            <p className="t-body">{hint.text}</p>
            <span className="t-caption">
              {hint.note}
              {url ? (
                <>
                  {' · '}
                  <a className="inline-link" href={url} target="_blank" rel="noreferrer">
                    Source
                  </a>
                </>
              ) : null}
            </span>
          </div>
        );
      })}
    </section>
  );
}
