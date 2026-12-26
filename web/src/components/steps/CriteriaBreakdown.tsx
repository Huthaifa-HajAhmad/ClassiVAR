import { formatStrength } from '../../lib/criteria';
import { formatPoints } from '../../lib/format';
import type { Applied, Assessment, AssessmentItem, CaseFile, Criterion } from '../../lib/types';

interface CriteriaBreakdownProps {
  list: Criterion[];
  caseFile: CaseFile;
  assessment: Assessment;
}

function chipTone(item: AssessmentItem): string {
  if (!item.counted) return 'neutral';
  return item.points < 0 ? 'benign' : 'pathogenic';
}

function PointsCell({ item }: { item: AssessmentItem }) {
  return (
    <td data-label="Points" className="align-right">
      <span className="t-figure">{formatPoints(item.points)}</span>
      {item.counted ? null : <span className="t-caption">Not counted</span>}
    </td>
  );
}

function ReasonCell({ guide, reason }: { guide: string | undefined; reason: string | null | undefined }) {
  return (
    <td data-label="Reason">
      {guide ? <span className="t-caption">{guide}</span> : null}
      {reason ? <span className="t-body">{reason}</span> : null}
      {guide || reason ? null : <span className="t-caption muted">No reason recorded</span>}
    </td>
  );
}

function BreakdownRow({ item, criterion, applied }: {
  item: AssessmentItem;
  criterion: Criterion | undefined;
  applied: Applied | undefined;
}) {
  const guide = criterion?.guides.find((answer) => answer.id === applied?.situation);
  return (
    <tr>
      <th scope="row" data-label="Criterion">
        <span className="code-title">
          <span className={`code-chip ${chipTone(item)}`}>{item.code}</span>{' '}
          <span className="t-body">{criterion?.title}</span>
        </span>
      </th>
      <td data-label="Strength">{applied ? formatStrength(applied.strength) : '—'}</td>
      <PointsCell item={item} />
      <ReasonCell guide={guide?.label} reason={applied?.reason} />
    </tr>
  );
}

/** Each applied criterion with its title, strength, points and reason, and the class total at the foot. */
export function CriteriaBreakdown({ list, caseFile, assessment }: CriteriaBreakdownProps) {
  return (
    <section className="cv-card" aria-labelledby="criteria-breakdown-title">
      <h2 id="criteria-breakdown-title" className="t-heading">What the class is made of</h2>
      {assessment.items.length === 0 ? (
        <p className="t-caption">No criteria applied yet.</p>
      ) : (
        <table className="breakdown-table" aria-labelledby="criteria-breakdown-title">
          <thead>
            <tr>
              <th scope="col">Criterion</th>
              <th scope="col">Strength</th>
              <th scope="col" className="align-right">Points</th>
              <th scope="col">Reason</th>
            </tr>
          </thead>
          <tbody>
            {assessment.items.map((item) => (
              <BreakdownRow
                key={item.code}
                item={item}
                criterion={list.find((entry) => entry.code === item.code)}
                applied={caseFile.today.find((entry) => entry.code === item.code)}
              />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2} data-label="Total">Total</th>
              <td className="align-right" data-label="Points">
                <span className="t-figure">{formatPoints(assessment.points)}</span>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
