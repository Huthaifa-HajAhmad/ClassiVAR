import type { CachedFinding } from '../../lib/prefetch';
import type { SuggestedStep } from '../../reviewEngine';
import { RetrievedContextStrip } from './RetrievedContextStrip';

/** Why a step comes early. A step that is only not reviewed yet needs no label. */
const RANK_LABELS: Partial<Record<SuggestedStep['rankKind'], string>> = {
  hint: 'Hint',
  deferred: 'Deferred',
  observation: 'Finding',
};

function orderWords(items: SuggestedStep[]): string {
  if (items.every((item) => item.rankKind === 'unreviewed')) {
    return 'Nothing points to a particular step yet, so this is the usual order. Answer the questions above to change it.';
  }
  return 'Steps with a hint from your answers come first, then deferred criteria, then findings you kept, then the rest. Suggestions never count evidence.';
}

function SuggestedCard({ item, onOpen }: { item: SuggestedStep; onOpen: () => void }) {
  return (
    <article
      data-testid="suggested-step-card"
      className="cv-card"
    >
      <div className="split">
        <div className="stack-1">
          <div className="row">
            <strong className="t-body strong">
              {item.name}
            </strong>
            {RANK_LABELS[item.rankKind] ? (
              <span className="code-chip words neutral">{RANK_LABELS[item.rankKind]}</span>
            ) : null}
          </div>
          <span className="t-caption">{item.question}</span>
        </div>
        <button
          id={`btn-suggested-open-${item.id}`}
          type="button"
          className="btn secondary sm"
          onClick={onOpen}
        >
          Open step
        </button>
      </div>
      {item.rankKind === 'unreviewed' ? null : (
        <span className="t-caption">
          <strong>Why first:</strong> {item.reason}
        </span>
      )}
      {item.missingCodes.length > 0 ? (
        <span className="t-caption">
          <strong>Not reviewed yet:</strong> {item.missingCodes.join(', ')}
        </span>
      ) : null}
      {item.knownFindings.length > 0 ? (
        <ul className="t-caption bullets">
          {item.knownFindings.map((finding, idx) => (
            <li key={idx}>{finding}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

interface SuggestedViewProps {
  items: SuggestedStep[] | undefined;
  retrievedFindings?: readonly CachedFinding[];
  predictionTool: string | null;
  onOpenStep: (index: number) => void;
  onShowAll: () => void;
}

export function SuggestedView({ items, retrievedFindings = [], predictionTool, onOpenStep, onShowAll }: SuggestedViewProps) {
  if (!items) {
    return (
      <div className="notice warning" role="alert">
        Suggestions are unavailable. Review the case in All criteria or reload the rules.
      </div>
    );
  }

  return (
    <div className="stack">
      <RetrievedContextStrip findings={retrievedFindings} predictionTool={predictionTool} />
      {items.length === 0 ? (
        <section className="cv-card">
          <strong className="t-body">No unresolved questions remain.</strong>
          <p className="t-caption">
            Every counted criterion has a decision. Review progress does not mean the class is
            settled; all criteria remain accessible.
          </p>
          <div>
            <button id="btn-suggested-open-all" type="button" className="btn secondary sm" onClick={onShowAll}>
              View all criteria
            </button>
          </div>
        </section>
      ) : (
        <>
          <p className="t-caption">{orderWords(items)}</p>
          {items.map((item) => (
            <SuggestedCard key={item.id} item={item} onOpen={() => onOpenStep(item.index)} />
          ))}
        </>
      )}
    </div>
  );
}
