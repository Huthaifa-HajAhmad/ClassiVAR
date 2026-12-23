import type { CachedFinding } from '../../lib/prefetch';
import { scoreBadgeForItem } from '../../lib/scoreBadge';
import { IconExternalLink } from '../Icons';

interface RetrievedContextStripProps {
  findings: readonly CachedFinding[];
  label?: string;
}

export function RetrievedContextStrip({
  findings,
  label = 'Retrieved reference (not auto-counted)',
}: RetrievedContextStripProps) {
  if (findings.length === 0) return null;

  return (
    <section className="retrieved-strip" aria-label={label}>
      <span className="t-label">{label}</span>
      {findings.map((finding, idx) => {
        const chipLabel = /gnomad|protvar|vep/i.test(finding.title)
          ? finding.title
          : `${finding.title} (${finding.source})`;
        const badge = scoreBadgeForItem(finding.title, finding.detail);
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
