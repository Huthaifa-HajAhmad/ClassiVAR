import { useState } from 'react';
import { gnomadVariantUrl, variantSlug } from '../../lib/gnomadLink';
import { IconExternalLink } from '../Icons';
import { SourceCoverage } from './SourceCoverage';

function browserLinks(hgvs: string): Array<[string, string]> {
  const slug = variantSlug(hgvs);
  return [
    ['gnomAD v4.1', gnomadVariantUrl(hgvs) ?? 'https://gnomad.broadinstitute.org/'],
    ['ProtVar', slug ? `https://www.ebi.ac.uk/ProtVar/query?search=${slug}&assembly=GRCh38` : 'https://www.ebi.ac.uk/ProtVar/'],
    ['All of Us Data Browser (best-effort)', `https://databrowser.researchallofus.org/variants${slug ? `/${slug}` : ''}`],
    ['dbNSFP', slug ? `https://query.dbnsfp.org/variant/${slug}` : 'https://query.dbnsfp.org/'],
  ];
}

export function ExternalBrowserLinks({ hgvs }: { hgvs: string }) {
  const [showCoverage, setShowCoverage] = useState(false);
  return (
    <>
      <div className="source-links" aria-label="External reference browsers">
        <span className="t-label">Open externally:</span>
        {browserLinks(hgvs).map(([name, href]) => (
          <a key={name} className="inline-link t-caption" href={href} target="_blank" rel="noreferrer">
            {name} <IconExternalLink size={12} />
          </a>
        ))}
        <span className="grow" />
        <button
          id="btn-toggle-source-coverage"
          type="button"
          className="btn quiet sm"
          aria-expanded={showCoverage}
          onClick={() => setShowCoverage((prev) => !prev)}
        >
          {showCoverage ? 'Hide source coverage' : 'Source coverage & limits'}
        </button>
      </div>
      {showCoverage ? <SourceCoverage /> : null}
    </>
  );
}
