import { useState } from 'react';
import { formatStrength } from '../../lib/criteria';
import type { Applied, Criterion, SavedRecord, Strength } from '../../lib/types';

interface ReportReconstructionProps {
  record: SavedRecord;
  list: Criterion[];
  index: number;
  update: (items: Applied[]) => string | null;
}

/** Lets the curator enter the criteria an earlier report used. It edits that report only, never today's evidence. */
export function ReportReconstruction({ record, list, index, update }: ReportReconstructionProps) {
  const [choice, setChoice] = useState('');
  const [strength, setStrength] = useState<Strength | ''>('');
  const rule = list.find(c => c.code === choice);
  return <details className="reconstruction">
    <summary className="btn quiet sm">Enter the criteria this report used</summary>
    <p className="t-caption">
      This scores the earlier report and does not change today's result. Enter only evidence you can justify.
    </p>
    <div className="stack-1">
      {record.criteria.map(item => <div className="row between" key={item.code}>
        <span className="row">
          <span className="code-chip neutral">{item.code}</span>
          <span className="t-body">{formatStrength(item.strength)}</span>
        </span>
        <button id={`remove-prior-${index}-${item.code}`} className="btn quiet sm"
          onClick={() => update(record.criteria.filter(row => row !== item))}>Remove {item.code}</button>
      </div>)}
    </div>
    <div className="form-grid">
      <label className="field-stack">
        <span className="t-label">Criterion</span>
        <select className="select" value={choice}
          onChange={event => { setChoice(event.target.value); setStrength(''); }}>
          <option value="">Choose criterion</option>
          {list.filter(c => !record.criteria.some(item => item.code === c.code))
            .map(c => <option key={c.code}>{c.code}</option>)}
        </select>
      </label>
      <label className="field-stack">
        <span className="t-label">Recorded strength</span>
        <select className="select" value={strength}
          onChange={event => setStrength(event.target.value as Strength)}>
          <option value="">Choose strength</option>
          {rule?.recordedStrengths.map(s => <option key={s} value={s}>
            {formatStrength(s)}{rule.strengths.includes(s) ? '' : " (above today's limit)"}
          </option>)}
        </select>
      </label>
      <button className="btn secondary sm" id={`add-prior-${index}`} disabled={!rule || !strength}
        onClick={() => {
          if (strength && update([...record.criteria, { code: choice, strength }]) === null) {
            setChoice('');
            setStrength('');
          }
        }}>Add to earlier report</button>
    </div>
  </details>;
}
