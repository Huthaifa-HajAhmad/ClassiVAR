import type { SavedRecord } from '../../lib/types';
import { Citations } from './Citations';

interface SavedRecordBodyProps {
  record: SavedRecord;
  noteCount: number;
  showProvenance: boolean;
}

function ImportedFrom({ source }: { source: NonNullable<SavedRecord['source']> }) {
  return (
    <div className="row">
      <span className="t-caption">Review status: {source.review_status || 'Unknown'}</span>
      <span className="t-caption">Imported {source.imported_on}</span>
      {source.stated_criteria ? (
        <span className="t-caption">
          Lab-stated codes (text only, not counted): <span className="t-code">{source.stated_criteria}</span>
        </span>
      ) : null}
    </div>
  );
}

export function SavedRecordBody({ record, noteCount, showProvenance }: SavedRecordBodyProps) {
  const source = record.source;
  return (
    <>
      {source ? <ImportedFrom source={source} /> : null}

      <p className="t-caption">
        {record.criteria.length > 0
          ? `${record.criteria.length} recorded criteria on this report.`
          : 'No criteria entered for this report. Lab text is never counted automatically.'}
        {noteCount > 0 ? ` ${noteCount} note${noteCount === 1 ? '' : 's'} of yours saved.` : ''}
      </p>

      {showProvenance && source ? (
        <div className="stack">
          <p className="t-caption">
            <strong>Evaluated:</strong> {source.last_evaluated ?? 'Date unknown'} · <strong>Imported:</strong>{' '}
            {source.imported_on}
          </p>
          <p className="t-caption pre-wrap">
            <strong>Original narrative:</strong> {source.narrative || 'No narrative provided.'}
          </p>
          <Citations pmids={source.pubmed_ids} />
        </div>
      ) : null}
    </>
  );
}
