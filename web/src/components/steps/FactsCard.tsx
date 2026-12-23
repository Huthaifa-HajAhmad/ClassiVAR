import { safeSourceUrl } from '../../lib/criteria';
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
    : 'Optional: answers add sourced hints and never score evidence.';
}

interface FactsCardProps {
  facts: RuleFact[];
  answers: Record<string, string>;
  open: boolean;
  onToggleOpen: () => void;
  onSetFact: (factId: string, answer: string | null) => void;
}

export function FactsCard({ facts, answers, open, onToggleOpen, onSetFact }: FactsCardProps) {
  if (facts.length === 0) return null;
  const hasAny = facts.some((f) => {
    const answer = answers[f.id];
    return Boolean(answer && f.answers.includes(answer));
  });
  const toggleLabel = open ? 'Hide' : hasAny ? 'Edit' : 'Answer';

  return (
    <section
      className="cv-card"
      style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 14px' }}
      aria-label="Optional variant context facts"
    >
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
          <strong className="t-label">Variant type and splicing</strong>
          {hasAny ? <span className="t-caption">{factsSummary(facts, answers)}</span> : null}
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p className="t-caption">
            Optional. Answers add hints to the steps below; they never apply, exclude or score
            criteria.
          </p>
          {facts.map((fact) => {
            const chosen = answers[fact.id];
            return (
              <div key={fact.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span className="t-body" style={{ fontWeight: 600 }}>
                  {fact.question}
                </span>
                <div className="row" style={{ flexWrap: 'wrap', gap: '6px' }}>
                  {fact.answers.map((answer, idx) => {
                    const active = chosen === answer;
                    return (
                      <button
                        key={answer}
                        id={`btn-fact-${fact.id}-${idx}`}
                        type="button"
                        className={`btn sm ${active ? 'primary' : 'secondary'}`}
                        aria-pressed={active}
                        aria-label={`${fact.question}: ${answerLabel(answer)}`}
                        onClick={() => onSetFact(fact.id, active ? null : answer)}
                      >
                        {answerLabel(answer)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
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
      style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 14px' }}
      aria-label="Sourced hints for this step"
    >
      <strong className="t-label">Hints · guidance only (does not score)</strong>
      {hints.map((hint) => {
        const src = byId.get(hint.source);
        const url = safeSourceUrl(src?.url);
        return (
          <div
            key={`${hint.fact}:${hint.answer}`}
            style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}
          >
            <p className="t-body">{hint.text}</p>
            <span className="t-caption">
              {hint.note}
              {url ? (
                <>
                  {' · '}
                  <a href={url} target="_blank" rel="noreferrer">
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
