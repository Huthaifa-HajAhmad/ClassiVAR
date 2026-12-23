import { useMemo, useState } from 'react';
import { formatStrength } from '../../lib/criteria';
import { readDeNovo, readPm3, type HelperTables } from '../../reviewEngine';
import type { HelperActions } from './HelperLocusForms';
import { HelperReadingBar } from './HelperReadingBar';
import { firstError, HelperInputError, parseOptionalCount, readSafely } from './HelperValidation';

export function DeNovoHelperForm({
  tables,
  actions,
}: {
  tables: HelperTables;
  actions: HelperActions;
}) {
  const table = tables.deNovo;
  const [counts, setCounts] = useState<Record<string, [string, string]>>({});
  const [recessive, setRecessive] = useState(false);

  const outcome = useMemo(() => {
    if (!table) return { result: null, error: null };
    const parsedPairs = table.phenotypes.map(
      (p) =>
        [
          parseOptionalCount(counts[p.id]?.[0] ?? '', `${p.label} (confirmed)`, { example: '2' }),
          parseOptionalCount(counts[p.id]?.[1] ?? '', `${p.label} (unconfirmed)`, { example: '2' }),
        ] as const,
    );
    const err = firstError(parsedPairs.flatMap(([c, u]) => [c, u]));
    if (err) return { result: null, error: err };
    const pairs: [number, number][] = parsedPairs.map(([c, u]) => [
      c.ok ? (c.value ?? 0) : 0,
      u.ok ? (u.value ?? 0) : 0,
    ]);
    if (pairs.every(([c, u]) => c === 0 && u === 0)) return { result: null, error: null };
    const safe = readSafely(() =>
      readDeNovo({ counts: pairs, recessive_without_second_variant: recessive }),
    );
    return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
  }, [table, counts, recessive]);
  const { result, error } = outcome;

  if (!table) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {table.phenotypes.map((row) => (
        <div key={row.id} className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <span className="t-caption" style={{ flex: '1 1 200px' }}>
            {row.label} ({row.confirmed}/{row.unconfirmed} pts)
          </span>
          <input
            id={`helper-dn-conf-${row.id}`}
            className="input"
            style={{ width: '68px' }}
            type="number"
            min="0"
            placeholder="Conf."
            aria-label={`${row.label} confirmed count`}
            value={counts[row.id]?.[0] ?? ''}
            onChange={(e) =>
              setCounts((prev) => ({
                ...prev,
                [row.id]: [e.target.value, prev[row.id]?.[1] ?? ''],
              }))
            }
          />
          <input
            id={`helper-dn-unconf-${row.id}`}
            className="input"
            style={{ width: '68px' }}
            type="number"
            min="0"
            placeholder="Unconf."
            aria-label={`${row.label} unconfirmed count`}
            value={counts[row.id]?.[1] ?? ''}
            onChange={(e) =>
              setCounts((prev) => ({
                ...prev,
                [row.id]: [prev[row.id]?.[0] ?? '', e.target.value],
              }))
            }
          />
        </div>
      ))}
      <label className="row t-caption" style={{ gap: '6px', alignItems: 'center' }}>
        <input
          id="helper-dn-recessive"
          type="checkbox"
          checked={recessive}
          onChange={(e) => setRecessive(e.target.checked)}
        />
        {table.recessiveText}
      </label>
      {error ? (
        <HelperInputError id="helper-dn-error" message={error} />
      ) : result ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span className="t-caption">
            Total {result.points} pts
            {result.loweredForRecessive ? ' (lowered one level for recessive rule)' : ''}
            {result.evidence ? ` · ${formatStrength(result.evidence.strength)}` : ''}
          </span>
          <div className="row" style={{ flexWrap: 'wrap', gap: '8px' }}>
            {result.evidence ? (
              <HelperReadingBar
                id="btn-helper-dn-ps2"
                reading={result.evidence}
                reason={`De novo helper: ${result.points} pts`}
                rivals={actions.rivalsFor(result.evidence.code)}
                kept={actions.isKept(result.evidence.code)}
                onApply={actions.onApply}
                onReplace={actions.onReplace}
                onKeep={actions.onKeep}
                onReconsider={actions.onReconsider}
                primary={false}
              />
            ) : null}
            {result.pm6 ? (
              <HelperReadingBar
                id="btn-helper-dn-pm6"
                reading={result.pm6}
                reason={`De novo helper: ${result.points} pts`}
                rivals={actions.rivalsFor(result.pm6.code)}
                kept={actions.isKept(result.pm6.code)}
                onApply={actions.onApply}
                onReplace={actions.onReplace}
                onKeep={actions.onKeep}
                onReconsider={actions.onReconsider}
                primary={false}
              />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function Pm3HelperForm({
  tables,
  actions,
}: {
  tables: HelperTables;
  actions: HelperActions;
}) {
  const table = tables.pm3;
  const [counts, setCounts] = useState<Record<string, string>>({});

  const outcome = useMemo(() => {
    if (!table) return { result: null, error: null };
    const parsed = table.rows.map((row) =>
      parseOptionalCount(counts[row.id] ?? '', row.label, { example: '2' }),
    );
    const err = firstError(parsed);
    if (err) return { result: null, error: err };
    const vals = parsed.map((p) => (p.ok ? (p.value ?? 0) : 0));
    if (vals.every((v) => v === 0)) return { result: null, error: null };
    const safe = readSafely(() => readPm3(vals));
    return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
  }, [table, counts]);
  const { result, error } = outcome;

  if (!table) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {table.rows.map((row) => (
        <div key={row.id} className="row" style={{ justifyContent: 'space-between', gap: '8px' }}>
          <label htmlFor={`helper-pm3-${row.id}`} className="t-caption">
            {row.label} ({row.points} pts each)
          </label>
          <input
            id={`helper-pm3-${row.id}`}
            className="input"
            style={{ width: '72px' }}
            type="number"
            min="0"
            value={counts[row.id] ?? ''}
            onChange={(e) => setCounts((prev) => ({ ...prev, [row.id]: e.target.value }))}
            aria-label={`PM3 count for ${row.label}`}
          />
        </div>
      ))}
      {error ? (
        <HelperInputError id="helper-pm3-error" message={error} />
      ) : result ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span className="t-caption">Total {result.points} pts</span>
          {result.evidence ? (
            <HelperReadingBar
              id="btn-helper-pm3-apply"
              reading={result.evidence}
              reason={`PM3 helper: ${result.points} pts`}
              rivals={actions.rivalsFor(result.evidence.code)}
              kept={actions.isKept(result.evidence.code)}
              onApply={actions.onApply}
              onReplace={actions.onReplace}
              onKeep={actions.onKeep}
              onReconsider={actions.onReconsider}
            />
          ) : (
            <span className="t-caption">Points do not reach a PM3 threshold.</span>
          )}
        </div>
      ) : null}
    </div>
  );
}
