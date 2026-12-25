import type { CachedFinding } from '../../lib/prefetch';
import type { SuggestedStep } from '../../reviewEngine';
import { RetrievedContextStrip } from './RetrievedContextStrip';

const RANK_LABELS: Record<SuggestedStep['rankKind'], string> = {
  hint: 'Hint',
  deferred: 'Deferred',
  observation: 'Finding',
  unreviewed: 'Open',
};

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <RetrievedContextStrip findings={retrievedFindings} predictionTool={predictionTool} />
      {items.length === 0 ? (
        <section className="cv-card" style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
          <p className="t-caption">
            Ranked deterministically by the engine: matching fact hints, deferred criteria, kept
            observations, then remaining questions. Suggestions never count evidence.
          </p>
          {items.map((item) => (
            <article
              key={item.id}
              data-testid="suggested-step-card"
              className="cv-card"
              style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '12px 14px' }}
            >
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'start', gap: '10px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                  <div className="row" style={{ gap: '8px', alignItems: 'center' }}>
                    <span className="code-chip neutral">{RANK_LABELS[item.rankKind]}</span>
                    <strong className="t-body" style={{ fontWeight: 600 }}>
                      {item.name}
                    </strong>
                  </div>
                  <span className="t-caption">{item.question}</span>
                </div>
                <button
                  id={`btn-suggested-open-${item.id}`}
                  type="button"
                  className="btn secondary sm"
                  onClick={() => onOpenStep(item.index)}
                >
                  Open step
                </button>
              </div>
              <span className="t-caption">
                <strong>Why:</strong> {item.reason}
              </span>
              {item.missingCodes.length > 0 ? (
                <span className="t-caption">
                  <strong>Missing / open:</strong> {item.missingCodes.join(', ')}
                </span>
              ) : null}
              {item.knownFindings.length > 0 ? (
                <ul className="t-caption" style={{ margin: '2px 0 0 18px', padding: 0 }}>
                  {item.knownFindings.map((finding, idx) => (
                    <li key={idx}>{finding}</li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </>
      )}
    </div>
  );
}
