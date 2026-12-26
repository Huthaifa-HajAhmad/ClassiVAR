import { useMemo, useState } from 'react';
import { readDeNovo, readPm3, type HelperTables } from '../../reviewEngine';
import { DeNovoCounts, DeNovoResult, Pm3Counts, Pm3Result } from './HelperCaseCountParts';
import type { HelperActions } from './HelperLocusForms';
import { countOf, firstError, HelperInputError, parseOptionalCount, readSafely } from './HelperValidation';

type DeNovoTable = HelperTables['deNovo'];

/** The confirmed and unconfirmed cases of each phenotype, checked before the engine sees them. */
function readDeNovoCounts(table: DeNovoTable, counts: Record<string, [string, string]>, recessive: boolean) {
  if (!table) return { result: null, error: null };
  const count = (text: string | undefined, label: string) => parseOptionalCount(text ?? '', label, { example: '2' });
  const parsed = table.phenotypes.map(
    ({ id, label }) =>
      [count(counts[id]?.[0], `${label} (confirmed)`), count(counts[id]?.[1], `${label} (unconfirmed)`)] as const,
  );
  const error = firstError(parsed.flat());
  if (error) return { result: null, error };
  const pairs = parsed.map(([confirmed, unconfirmed]): [number, number] => [countOf(confirmed), countOf(unconfirmed)]);
  if (pairs.flat().every((n) => n === 0)) return { result: null, error: null };
  const safe = readSafely(() => readDeNovo({ counts: pairs, recessive_without_second_variant: recessive }));
  return safe.ok ? { result: safe.value, error: null } : { result: null, error: safe.error };
}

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

  const { result, error } = useMemo(() => readDeNovoCounts(table, counts, recessive), [table, counts, recessive]);

  if (!table) return null;

  return (
    <div className="stack">
      <DeNovoCounts rows={table.phenotypes} counts={counts} onCounts={setCounts} />
      <label className="row t-caption">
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
        <DeNovoResult result={result} actions={actions} />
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
    <div className="stack">
      <Pm3Counts rows={table.rows} counts={counts} onCounts={setCounts} />
      {error ? (
        <HelperInputError id="helper-pm3-error" message={error} />
      ) : result ? (
        <Pm3Result result={result} actions={actions} />
      ) : null}
    </div>
  );
}
