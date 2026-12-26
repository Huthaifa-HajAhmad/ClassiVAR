import { formatStrength } from '../../lib/criteria';
import type { HelperTables, LocusReading as Reading } from '../../reviewEngine';
import { ScoreOriginCaption } from './HelperFields';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';

type LocusTable = NonNullable<HelperTables['locusEvidence']>;

export function SegregationCounts({
  kinds,
  counts,
  onCounts,
}: {
  kinds: LocusTable['segregation'];
  counts: Record<string, string>;
  onCounts: (update: (prev: Record<string, string>) => Record<string, string>) => void;
}) {
  return (
    <div className="helper-counts">
      {kinds.map((kind) => (
        <div key={kind.id} className="helper-count-row">
          <label htmlFor={`helper-seg-${kind.id}`} className="t-label">
            {kind.label} (score {kind.pointsEach} each)
          </label>
          <input
            id={`helper-seg-${kind.id}`}
            className="input count"
            type="number"
            min="0"
            value={counts[kind.id] ?? ''}
            onChange={(e) => onCounts((prev) => ({ ...prev, [kind.id]: e.target.value }))}
            aria-label={`Count for ${kind.label}`}
          />
        </div>
      ))}
    </div>
  );
}

function LocusChoice({
  index,
  choice,
  total,
  actions,
}: {
  index: number;
  choice: Reading['choices'][number];
  total: number;
  actions: HelperActions;
}) {
  const readings = [
    { key: 'pp1', reading: choice.pp1 },
    { key: 'pp4', reading: choice.pp4 },
  ];
  const words = readings
    .flatMap(({ reading }) => (reading ? [`${reading.code} ${formatStrength(reading.strength)}`] : []))
    .join(' + ');
  return (
    <div className="stack-1">
      <span className="t-body strong">
        Segregation score {total} → {words}
      </span>
      <div className="row">
        {readings.map(({ key, reading }) =>
          reading ? (
            <HelperReadingBar
              key={key}
              id={`btn-helper-locus-${key}-${index}`}
              reading={reading}
              reason={`Segregation helper: segregation score ${total}`}
              actions={actions}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}

export function LocusReading({
  result,
  locus,
  familyLeftOut,
  actions,
}: {
  result: Reading;
  locus: LocusTable;
  /** Families were typed, but the curator has not said that PP1 may be counted. */
  familyLeftOut: boolean;
  actions: HelperActions;
}) {
  return (
    <div className="stack">
      <span className="t-caption">
        Segregation score {result.total} = PP1 {result.pp1Points} + PP4 {result.pp4Points}
        {result.capped ? ` (limited from ${result.sum} to ${locus.capPoints})` : ''}
      </span>
      {familyLeftOut ? (
        <span className="t-caption">
          PP1 is not counted. Tick the box above only if more than one gene can cause this phenotype.
        </span>
      ) : null}
      {result.belowTextMinimum ? (
        <span className="t-caption">Yield is below the paper text minimum ({locus.yieldTextMinimum}%).</span>
      ) : null}
      {result.choices.length === 0 ? (
        <span className="t-caption">The segregation score does not reach a published strength.</span>
      ) : (
        result.choices.map((choice, idx) => (
          <LocusChoice key={idx} index={idx} choice={choice} total={result.total} actions={actions} />
        ))
      )}
      <ScoreOriginCaption />
    </div>
  );
}
