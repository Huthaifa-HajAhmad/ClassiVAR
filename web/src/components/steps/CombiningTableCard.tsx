import { tryCombiningTable } from '../../reviewEngine';
import type { CaseFile } from '../../lib/types';
import type { TableGroup, TableLine } from '../../generated/engine';
import { RuleStatusPill } from '../RuleStatusPill';

function Row({ row }: { row: TableLine }) {
  return (
    <li className={row.met ? 'table-line met' : 'table-line'}>
      <span>{row.text}</span>
      <span className="table-need t-caption">
        {row.met ? <strong>Met</strong> : row.needs.map(need => `${need.held} of ${need.asked}`).join(' + ')}
      </span>
      {row.notes.map(note => <span key={note} className="t-caption table-note">{note}</span>)}
    </li>
  );
}

function Group({ group }: { group: TableGroup }) {
  return (
    <details id={`table-group-${group.classKey}`} open={group.met > 0}>
      <summary>
        <span className="row-nowrap">
          <span className={`class-badge ${group.classKey}`}>{group.label}</span>
          <span className="t-caption">{group.met} of {group.rows.length} rows met</span>
        </span>
      </summary>
      <ul className="table-lines">{group.rows.map(row => <Row key={row.text} row={row} />)}</ul>
    </details>
  );
}

/** The 2015 ACMG/AMP table with today's evidence marked, so a reader can check the class by hand. */
export function CombiningTableCard({ file, status }: { file: CaseFile; status: string }) {
  const result = tryCombiningTable(file);
  if (!result.ok) return <p className="notice warning" role="alert">Cannot show the 2015 table. {result.error}</p>;
  if (!result.value) return null;
  return (
    <section id="combining-table" className="cv-card" aria-labelledby="combining-table-title">
      <div className="explain-head">
        <h2 id="combining-table-title" className="t-heading">The 2015 combining table</h2>
        <RuleStatusPill status={status} />
      </div>
      <p className="t-body">{result.value.summary}</p>
      <p className="t-caption">Each row lists the criteria it needs. “1 of 2” means one is applied and two are needed.</p>
      {result.value.groups.map(group => <Group key={group.classKey} group={group} />)}
    </section>
  );
}
