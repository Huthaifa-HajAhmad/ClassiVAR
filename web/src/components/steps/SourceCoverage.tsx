import { SOURCE_COVERAGE } from '../../lib/sourceCoverage';

const STATUS_LABELS = {
  available: 'Available',
  partial: 'Partial',
  not_integrated: 'External link only',
} as const;

export function SourceCoverage() {
  return (
    <div className="cv-card">
      <ul className="result-list">
        {SOURCE_COVERAGE.map((entry) => (
          <li key={entry.id} className="result-row">
            <strong className="t-body">
              {entry.categoryLabel}: {entry.name}
            </strong>
            <span className="code-chip words neutral">{STATUS_LABELS[entry.status]}</span>
            <div className="result-detail stack-1">
              <p className="t-caption">{entry.summary}</p>
              <p className="t-caption muted">Limitations: {entry.limitations}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
