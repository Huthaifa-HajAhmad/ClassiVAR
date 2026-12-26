import { tryReportHistory, type ReportHistoryScore } from '../../reviewEngine';
import { compareConditions } from '../../lib/caseHelpers';
import { CLASS_LABELS, classKeyFromLabel, formatPoints } from '../../lib/format';
import { formatStrength } from '../../lib/criteria';
import type { CaseFile, Criterion, SavedRecord } from '../../lib/types';
import { RuleStatusPill } from '../RuleStatusPill';
import { ReportReconstruction } from './ReportReconstruction';

interface Props {
  file: CaseFile;
  status: string;
  list: Criterion[];
  commit: (next: CaseFile) => string | null;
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

function Reconstructed({ score, status }: { score: ReportHistoryScore; status: string }) {
  if (!score) return <p>No earlier criteria entered.</p>;
  if ('error' in score) return <p role="alert">{score.error}</p>;
  const key = classKeyFromLabel(score.classification);
  return <>
    <div className="row baseline">
      {key ? <span className={`class-badge ${key}`}>{score.classification}</span> : <span>No class available</span>}
      <span><span className="t-figure">{formatPoints(score.points)}</span> points</span>
      <RuleStatusPill status={status} />
    </div>
    <p className="t-caption">{score.reasons.join(' ')}</p>
  </>;
}

function ReportCard({ file, status, list, commit, record, index, score }: Props & {
  record: SavedRecord;
  index: number;
  score: ReportHistoryScore;
}) {
  return <article className="cv-card">
    <h3 className="t-heading">{record.year ?? 'Date unknown'} · {record.label}</h3>
    <dl className="report-facts">
      <dt className="t-label">Reported</dt>
      <dd>{record.class ? CLASS_LABELS[record.class] : 'Class not stated'} {record.reported_tier}</dd>
      <dt className="t-label">Reconstructed</dt>
      <dd><Reconstructed score={score} status={status} /></dd>
      <dt className="t-label">Condition</dt>
      <dd>
        <p>{record.condition?.name || 'Condition unknown'} · {record.condition?.mondo || 'No MONDO identifier'}</p>
        <Comparison file={file} record={record} />
      </dd>
      <dt className="t-label">Criteria</dt>
      <dd>{record.criteria.length ? record.criteria.map(c => `${c.code} (${formatStrength(c.strength)})`).join(', ') : 'None entered'}</dd>
    </dl>
    {record.source && <div className="row">
      <span className="t-caption">{record.source.accession} · {record.source.review_status}</span>
      {record.source.pubmed_ids?.map(id =>
        <a key={id} className="inline-link t-caption" href={`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`}
          target="_blank" rel="noreferrer">PubMed {id}</a>)}
    </div>}
    <ReportReconstruction record={record} index={index} list={list} update={criteria => commit({
      ...file, records: file.records.map(r => r === record ? { ...r, criteria } : r),
    })} />
  </article>;
}

export function ReportTimeline({ file, status, list, commit }: Props) {
  if (!file.records.length) return null;
  const result = tryReportHistory(file);
  if (!result.ok) {
    return (
      <section className="report-timeline" aria-labelledby="report-timeline-title">
        <h2 id="report-timeline-title" className="t-heading">Report timeline</h2>
        <div className="notice warning" role="alert">
          Could not score report history: {result.error}
        </div>
      </section>
    );
  }
  const scores = result.scores;
  const rows = file.records.map((record, index) => ({ record, index }));
  rows.sort((a, b) => String(a.record.year ?? 'z').localeCompare(String(b.record.year ?? 'z')));
  return <section className="report-timeline" aria-labelledby="report-timeline-title">
    <h2 id="report-timeline-title" className="t-heading">Report timeline</h2>
    {rows.map(({ record, index }) => <ReportCard key={index} file={file} status={status} list={list}
      commit={commit} record={record} index={index} score={scores[index] ?? null} />)}
  </section>;
}
