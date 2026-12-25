import { tryCompareReports } from '../../reviewEngine';
import type { CaseFile } from '../../lib/types';
import { RuleStatusPill } from '../RuleStatusPill';

interface ReportComparisonProps {
  file: CaseFile;
  status: string;
  commit: (next: CaseFile) => string | null;
}

/** Why today's class differs from an earlier report, change by change. The words come from the engine. */
export function ReportComparison({ file, status, commit }: ReportComparisonProps) {
  if (!file.records.length) return null;
  const result = tryCompareReports(file);
  if (!result.ok) return <p className="notice warning" role="alert">Cannot compare reports. {result.error}</p>;
  const { comparable, verdict, changes, note } = result.value;

  // A saved choice may name a report for another condition. The engine skips it, so the list does too.
  const saved = file.comparison_record;
  const chosen = saved !== undefined && saved !== null && comparable.includes(saved) ? saved : '';

  const choose = (value: string) => {
    const next = { ...file };
    if (value === '') delete next.comparison_record;
    else next.comparison_record = Number(value);
    commit(next);
  };

  return (
    <section id="report-comparison" className="cv-card" aria-labelledby="report-comparison-title">
      <div className="explain-head">
        <h2 id="report-comparison-title" className="t-heading">Why today differs from an earlier report</h2>
        <RuleStatusPill status={status} />
      </div>
      {comparable.length > 1 ? (
        <label className="explain-choice" htmlFor="comparison-report">
          Compare with
          <select id="comparison-report" className="input" value={chosen}
            onChange={event => choose(event.target.value)}>
            <option value="">Latest report</option>
            {comparable.map(index => {
              const record = file.records[index];
              return record && <option key={index} value={index}>{record.label} · {record.year ?? 'Date unknown'}</option>;
            })}
          </select>
        </label>
      ) : null}
      {verdict ? (
        <>
          <p className="t-body"><strong><span aria-hidden="true">{verdict.symbol} </span>{verdict.title}</strong></p>
          <p className="t-body">{verdict.detail}</p>
          <p className="t-caption">This is a candidate for you to review, not a decision.</p>
          {verdict.caution ? <p className="notice warning" role="note">{verdict.caution}</p> : null}
        </>
      ) : null}
      {changes.length ? (
        <ul className="explain-changes">
          {changes.map(change => <li key={change} className="t-body">{change}</li>)}
        </ul>
      ) : null}
      {verdict && !changes.length && !note ? <p className="t-caption">No differences from this report.</p> : null}
      {note ? <p className="t-caption">{note}</p> : null}
    </section>
  );
}
