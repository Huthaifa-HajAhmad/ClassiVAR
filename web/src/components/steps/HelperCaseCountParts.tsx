import { formatStrength } from '../../lib/criteria';
import type { DeNovoReading, EvidenceReading, HelperTables, Pm3Reading } from '../../reviewEngine';
import { ScoreOriginCaption } from './HelperFields';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';

type DeNovoRows = NonNullable<HelperTables['deNovo']>['phenotypes'];
type Pm3Rows = NonNullable<HelperTables['pm3']>['rows'];
type Update<T> = (update: (prev: Record<string, T>) => Record<string, T>) => void;

export function DeNovoCounts({
  rows,
  counts,
  onCounts,
}: {
  rows: DeNovoRows;
  counts: Record<string, [string, string]>;
  onCounts: Update<[string, string]>;
}) {
  const set = (id: string, column: 0 | 1, value: string) =>
    onCounts((prev) => {
      const pair: [string, string] = [prev[id]?.[0] ?? '', prev[id]?.[1] ?? ''];
      pair[column] = value;
      return { ...prev, [id]: pair };
    });
  const columns = [
    { index: 0, key: 'conf', name: 'confirmed' },
    { index: 1, key: 'unconf', name: 'unconfirmed' },
  ] as const;

  return (
    <div className="helper-counts two">
      <span className="t-label">Phenotype (score per case, confirmed / unconfirmed)</span>
      <span className="t-label">Confirmed</span>
      <span className="t-label">Unconfirmed</span>
      {rows.map((row) => (
        <div key={row.id} className="helper-count-row">
          <span className="t-caption">
            {row.label} ({row.confirmed} / {row.unconfirmed})
          </span>
          {columns.map(({ index, key, name }) => (
            <input
              key={key}
              id={`helper-dn-${key}-${row.id}`}
              className="input count"
              type="number"
              min="0"
              aria-label={`${row.label} ${name} count`}
              value={counts[row.id]?.[index] ?? ''}
              onChange={(e) => set(row.id, index, e.target.value)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Pm3Counts({
  rows,
  counts,
  onCounts,
}: {
  rows: Pm3Rows;
  counts: Record<string, string>;
  onCounts: Update<string>;
}) {
  return (
    <div className="helper-counts">
      {rows.map((row) => (
        <div key={row.id} className="helper-count-row">
          <label htmlFor={`helper-pm3-${row.id}`} className="t-label">
            {row.label} (score {row.points} each)
          </label>
          <input
            id={`helper-pm3-${row.id}`}
            className="input count"
            type="number"
            min="0"
            value={counts[row.id] ?? ''}
            onChange={(e) => onCounts((prev) => ({ ...prev, [row.id]: e.target.value }))}
            aria-label={`PM3 count for ${row.label}`}
          />
        </div>
      ))}
    </div>
  );
}

function readingWords(reading: EvidenceReading): string {
  return `${reading.code} ${formatStrength(reading.strength)}`;
}

export function DeNovoResult({ result, actions }: { result: DeNovoReading; actions: HelperActions }) {
  const readings = [
    { id: 'btn-helper-dn-ps2', reading: result.evidence },
    { id: 'btn-helper-dn-pm6', reading: result.pm6 },
  ];
  const words = readings.flatMap(({ reading }) => (reading ? [readingWords(reading)] : [])).join(' · ');
  return (
    <div className="stack">
      <span className="t-body strong">
        De novo score {result.points}
        {words ? ` → ${words}` : ' does not reach a published strength'}
      </span>
      {result.loweredForRecessive ? (
        <span className="t-caption">Lowered one level by the recessive rule.</span>
      ) : null}
      <div className="row">
        {readings.map(({ id, reading }) =>
          reading ? (
            <HelperReadingBar
              key={id}
              id={id}
              reading={reading}
              reason={`De novo helper: de novo score ${result.points}`}
              actions={actions}
            />
          ) : null,
        )}
      </div>
      <ScoreOriginCaption />
    </div>
  );
}

export function Pm3Result({ result, actions }: { result: Pm3Reading; actions: HelperActions }) {
  return (
    <div className="stack">
      <span className="t-body strong">
        PM3 score {result.points}
        {result.evidence ? ` → ${readingWords(result.evidence)}` : ' does not reach a PM3 strength'}
      </span>
      {result.evidence ? (
        <HelperReadingBar
          id="btn-helper-pm3-apply"
          reading={result.evidence}
          reason={`PM3 helper: PM3 score ${result.points}`}
          actions={actions}
        />
      ) : null}
      <ScoreOriginCaption />
    </div>
  );
}
