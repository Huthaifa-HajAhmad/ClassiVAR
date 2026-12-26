import { clinvarSubmissionUrl, formatInheritanceLabel } from '../../lib/clinvarImport';
import type { CaseFile, LookupItem, Submission } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { Citations } from './Citations';
import { KeepObservationButton } from './KeepObservationButton';

interface ClinVarSubmissionDetailsProps {
  caseFile: CaseFile;
  item: LookupItem & { submission: Submission };
  source: string;
  fetchedOn: string;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}

function SubmittedCondition({ condition }: { condition: Submission['condition'] }) {
  return (
    <div className="row">
      <span className="t-caption">Condition: {condition?.name || 'Unknown'}</span>
      {condition?.mondo ? <span className="code-chip neutral">{condition.mondo}</span> : null}
      <span className="t-caption">Inheritance: {formatInheritanceLabel(condition?.inheritance)}</span>
    </div>
  );
}

export function ClinVarSubmissionDetails(props: ClinVarSubmissionDetailsProps) {
  const sub = props.item.submission;
  const link = clinvarSubmissionUrl(sub);
  return (
    <div className="clinvar-row-details stack">
      <p className="t-caption">
        <strong>Published class:</strong> {sub.classification || 'Unknown'} · <strong>Retrieved:</strong> {props.fetchedOn}
      </p>
      <SubmittedCondition condition={sub.condition} />
      <p className="t-caption">
        <strong>Lab-stated criteria (reference text only — never counted):</strong>{' '}
        {sub.stated_criteria ? <span className="t-code">{sub.stated_criteria}</span> : 'None stated'}
      </p>
      <p className="t-caption pre-wrap">
        <strong>Narrative:</strong> {sub.narrative || 'No narrative provided.'}
      </p>
      <Citations pmids={sub.pubmed_ids} />
      {link ? (
        <a href={link} target="_blank" rel="noreferrer" className="inline-link t-caption">
          View on ClinVar ({sub.variation_accession ?? sub.accession})
        </a>
      ) : (
        <span className="t-caption">ClinVar link unavailable</span>
      )}
      <KeepObservationButton
        id={`btn-keep-scv-${sub.accession}`}
        caseFile={props.caseFile}
        item={props.item}
        source={props.source}
        fetchedOn={props.fetchedOn}
        onKeepLookup={props.onKeepLookup}
      />
    </div>
  );
}
