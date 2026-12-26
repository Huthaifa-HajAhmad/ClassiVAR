import type { CachedFinding } from '../../lib/prefetch';
import { isScoreHidden } from '../../lib/predictionTool';
import { badgeForItem } from '../../lib/scoreBadge';
import { IconExternalLink } from '../Icons';

interface RetrievedContextStripProps {
  findings: readonly CachedFinding[];
  /** The tool the curator chose. Until then the scores are only counted. */
  predictionTool: string | null;
}

const SHOWN_CITATIONS = 3;
/** The links beside the text name the articles, so the same numbers are left out of the text. */
const CITATION_LIST = /\s*PubMed IDs:.*$/s;

const LABEL = 'Found by the public sources (not counted)';

function FindingLine({ finding, predictionTool }: { finding: CachedFinding; predictionTool: string | null }) {
  const title = /gnomad|protvar|vep/i.test(finding.title) ? finding.title : `${finding.title} (${finding.source})`;
  const badge = badgeForItem(finding, predictionTool);
  return (
    <div className="row baseline">
      <strong className="t-caption strong">{title}</strong>
      {badge ? <span className={`code-chip words ${badge.cls}`}>{badge.label}</span> : null}
      <span className="t-caption">{finding.pmids.length > 0 ? finding.detail.replace(CITATION_LIST, '') : finding.detail}</span>
      {finding.pmids.slice(0, SHOWN_CITATIONS).map((pmid) => (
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
      {finding.pmids.length > SHOWN_CITATIONS ? (
        <span className="t-caption">and {finding.pmids.length - SHOWN_CITATIONS} more, listed on the Evidence page</span>
      ) : null}
    </div>
  );
}

function HiddenScores({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className="t-caption">
      {count} prediction {count === 1 ? 'score' : 'scores'} found. Choose one prediction tool to see{' '}
      {count === 1 ? 'it' : 'them'}, on the Evidence step or in the prediction worksheet.
    </p>
  );
}

export function RetrievedContextStrip({ findings, predictionTool }: RetrievedContextStripProps) {
  if (findings.length === 0) return null;
  const shown = findings.filter((finding) => !isScoreHidden(finding, predictionTool));

  return (
    <section className="cv-sunken" aria-label={LABEL}>
      <span className="t-label">{LABEL}</span>
      {shown.map((finding, idx) => (
        <FindingLine
          key={`${finding.endpoint}-${finding.title}-${idx}`}
          finding={finding}
          predictionTool={predictionTool}
        />
      ))}
      <HiddenScores count={findings.length - shown.length} />
    </section>
  );
}
