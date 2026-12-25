import { useState } from 'react';
import { tryReportHistory, type ReportHistoryScore } from '../../reviewEngine';
import { compareConditions } from '../../lib/caseHelpers';
import { CLASS_LABELS, formatPoints } from '../../lib/format';
import { formatStrength } from '../../lib/criteria';
import type { Applied, CaseFile, Criterion, SavedRecord, Strength } from '../../lib/types';
import { RuleStatusPill } from '../RuleStatusPill';

type Score = ReportHistoryScore;

interface Props {
  file: CaseFile;
  status: string;
  list: Criterion[];
  commit: (next: CaseFile) => string | null;
}

function Reconstruction({ record, list, index, update }: {
  record: SavedRecord;
  list: Criterion[];
  index: number;
  update: (items: Applied[]) => string | null;
}) {
  const [choice, setChoice] = useState('');
  const [strength, setStrength] = useState<Strength | ''>('');
  const rule = list.find(c => c.code === choice);
  return <details className="reconstruction">
    <summary>Reconstruct this report</summary>
    <p>Enter only evidence you can justify. This edits the earlier record and leaves today's evidence unchanged.</p>
    {record.criteria.map(item => <div className="row" key={item.code}>
      {item.code} · {formatStrength(item.strength)}
      <button id={`remove-prior-${index}-${item.code}`} className="btn sm"
        onClick={() => update(record.criteria.filter(row => row !== item))}>Remove {item.code}</button>
    </div>)}
    <div className="row">
      <label>Criterion<select className="input" value={choice}
        onChange={event => { setChoice(event.target.value); setStrength(''); }}>
        <option value="">Choose criterion</option>
        {list.filter(c => !record.criteria.some(item => item.code === c.code))
          .map(c => <option key={c.code}>{c.code}</option>)}
      </select></label>
      <label>Recorded strength<select className="input" value={strength}
        onChange={event => setStrength(event.target.value as Strength)}>
        <option value="">Choose strength</option>
        {rule?.recordedStrengths.map(s => <option key={s} value={s}>
          {formatStrength(s)}{rule.strengths.includes(s) ? '' : " (above today's limit)"}
        </option>)}
      </select></label>
      <button className="btn sm" id={`add-prior-${index}`} disabled={!rule || !strength}
        onClick={() => {
          if (strength && update([...record.criteria, { code: choice, strength }]) === null) {
            setChoice('');
            setStrength('');
          }
        }}>Add to earlier report</button>
    </div>
  </details>;
}

function Comparison({ file, record }: { file: CaseFile; record: SavedRecord }) {
  const match = compareConditions(file.condition, record.condition);
  if (match === 'different') return <p>Different condition (MONDO IDs differ) — shown for context, never compared.</p>;
  if (match !== 'same') return <p>Condition match unknown. Check the identifiers before comparing.</p>;
  const shared = record.criteria.flatMap((a) => {
    const current = file.today.find((b) => b.code === a.code);
    if (!current) return [];
    return [
      a.strength === current.strength
        ? a.code
        : `${a.code} (${formatStrength(a.strength)} → ${formatStrength(current.strength)})`,
    ];
  });
  return <>
    <p>Same condition.</p>
    {record.criteria.length > 0 && <p>Shared criteria · {shared.join(', ') || 'None'}</p>}
  </>;
}

function ScoreDetails({ score }: { score: Score }) {
  if (!score) return <p>No earlier criteria entered.</p>;
  if ('error' in score) return <p role="alert">{score.error}</p>;
  return <>
    <p>Reconstructed · {score.classification ?? 'No class available'} · {formatPoints(score.points)} points</p>
    <p className="t-caption">{score.reasons.join(' ')}</p>
  </>;
}

export function ReportTimeline({ file, status, list, commit }: Props) {
  if (!file.records.length) return null;
  const result = tryReportHistory(file);
  if (!result.ok) {
    return (
      <section className="section">
        <h2 className="t-heading">Report timeline</h2>
        <div className="notice warning" role="alert">
          Could not score report history: {result.error}
        </div>
      </section>
    );
  }
  const scores = result.scores;
  const rows = file.records.map((record, index) => ({ record, index }));
  rows.sort((a, b) => String(a.record.year ?? 'z').localeCompare(String(b.record.year ?? 'z')));
  return <section className="section">
    <h2 className="t-heading">Report timeline</h2>
    {rows.map(({ record, index }) => <article key={index} className="cv-card">
      <div className="row">
        <strong>{record.year ?? 'Date unknown'} · {record.label}</strong>
        <RuleStatusPill status={status} />
      </div>
      <p>{record.condition?.name || 'Condition unknown'} · {record.condition?.mondo || 'No MONDO identifier'}</p>
      <p>Reported · {record.class ? CLASS_LABELS[record.class] : 'Class not stated'} {record.reported_tier}</p>
      <ScoreDetails score={scores[index] ?? null} />
      <Comparison file={file} record={record} />
      <p>{record.criteria.map(c => `${c.code} (${formatStrength(c.strength)})`).join(', ')}</p>
      {record.source && <div className="row">
        <span>{record.source.accession} · {record.source.review_status}</span>
        {record.source.pubmed_ids?.map(id =>
          <a key={id} href={`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`}
            target="_blank" rel="noreferrer">PubMed {id}</a>)}
      </div>}
      <Reconstruction record={record} index={index} list={list} update={criteria => commit({
        ...file, records: file.records.map(r => r === record ? { ...r, criteria } : r),
      })} />
    </article>)}
  </section>;
}
