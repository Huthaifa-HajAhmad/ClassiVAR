import type { CachedFinding } from '../../lib/prefetch';
import { isScoreHidden } from '../../lib/predictionTool';
import { badgeForItem } from '../../lib/scoreBadge';
import { IconExternalLink } from '../Icons';

interface RetrievedContextStripProps {
  findings: readonly CachedFinding[];
  predictionTool: string | null;
  label?: string;
}

export function RetrievedContextStrip({
  findings,
  predictionTool,
  label = 'Retrieved reference (not auto-counted)',
}: RetrievedContextStripProps) {
  if (findings.length === 0) return null;
  const shown = findings.filter((finding) => !isScoreHidden(finding, predictionTool));
  const hidden = findings.length - shown.length;

  return (
    <section className="retrieved-strip" aria-label={label}>
      <span className="t-label">{label}</span>
      {hidden > 0 ? (
        <span className="t-caption">
          {hidden} prediction {hidden === 1 ? 'score' : 'scores'} found. Choose one prediction tool to see {hidden === 1 ? 'it' : 'them'}, on the Evidence step or in the prediction worksheet.
        </span>
      ) : null}
      {shown.map((finding, idx) => {
        const chipLabel = /gnomad|protvar|vep/i.test(finding.title)
          ? finding.title
          : `${finding.title} (${finding.source})`;
        const badge = badgeForItem(finding, predictionTool);
        return (
          <div key={`${finding.endpoint}-${finding.title}-${idx}`} className="row" style={{ gap: '6px', flexWrap: 'wrap', alignItems: 'baseline' }}>
            <span className="code-chip neutral">{chipLabel}</span>
            {badge ? <span className={`code-chip ${badge.cls}`}>{badge.label}</span> : null}
            <span className="t-caption">{finding.detail}</span>
            {finding.pmids.slice(0, 3).map((pmid) => (
              <a
                key={pmid}
                className="inline-link t-caption"
                href={`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(pmid)}/`}
                target="_blank"
                rel="noreferrer"
              >
                PMID {pmid}
                <IconExternalLink size={11} />
              </a>
            ))}
          </div>
        );
      })}
    </section>
  );
}
