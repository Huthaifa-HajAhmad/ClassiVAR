import type { PopulationResult } from '../../generated/engine';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';

export function PopulationResultList({
  result,
  origin,
  actions,
}: {
  result: PopulationResult;
  /** Where the numbers were copied from. Empty when the curator typed or changed one. */
  origin: string;
  actions: HelperActions;
}) {
  return (
    <div className="stack">
      {result.maxCredibleFrequency !== null ? (
        <span className="t-caption">
          Max credible frequency: {result.maxCredibleFrequency.toExponential(3)}
        </span>
      ) : null}
      {result.findings.map((finding) => (
        <div key={finding.code} className="row between">
          <span className="t-caption">
            <strong>{finding.code}:</strong> {finding.why}
          </span>
          {finding.reading ? (
            <HelperReadingBar
              id={`btn-helper-pop-${finding.code}`}
              reading={finding.reading}
              reason={`Population helper: ${finding.why}${origin ? ` ${origin}.` : ''}`}
              actions={actions}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}
