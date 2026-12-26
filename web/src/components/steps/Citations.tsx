import { pubmedUrl } from '../../lib/clinvarImport';

export function Citations({ pmids }: { pmids: string[] }) {
  return (
    <div className="row">
      <span className="t-caption">
        <strong>Citations:</strong>
      </span>
      {pmids.length === 0 ? <span className="t-caption">None cited</span> : null}
      {pmids.map((pmid) => {
        const href = pubmedUrl(pmid);
        return href ? (
          <a key={pmid} href={href} target="_blank" rel="noreferrer" className="code-chip neutral">
            PMID {pmid}
          </a>
        ) : null;
      })}
    </div>
  );
}
