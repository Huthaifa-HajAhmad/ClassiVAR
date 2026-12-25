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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {result.maxCredibleFrequency !== null ? (
        <span className="t-caption">
          Max credible frequency: {result.maxCredibleFrequency.toExponential(3)}
        </span>
      ) : null}
      {result.findings.map((finding) => (
        <div
          key={finding.code}
          className="row"
          style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
        >
          <span className="t-caption">
            <strong>{finding.code}:</strong> {finding.why}
          </span>
          {finding.reading ? (
            <HelperReadingBar
              id={`btn-helper-pop-${finding.code}`}
              reading={finding.reading}
              reason={`Population helper: ${finding.why}${origin ? ` ${origin}.` : ''}`}
              rivals={actions.rivalsFor(finding.reading.code)}
              kept={actions.isKept(finding.reading.code)}
              onApply={actions.onApply}
              onReplace={actions.onReplace}
              onKeep={actions.onKeep}
              onReconsider={actions.onReconsider}
              primary={false}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}
