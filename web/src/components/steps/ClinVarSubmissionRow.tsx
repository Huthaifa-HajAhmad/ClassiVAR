import { useState } from 'react';
import { compareConditions } from '../../lib/caseHelpers';
import { CLASS_LABELS, CLASS_SHORT } from '../../lib/format';
import type { CaseFile, LookupItem, Submission } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { ClinVarSubmissionDetails } from './ClinVarSubmissionDetails';

interface ClinVarSubmissionRowProps {
  caseFile: CaseFile;
  item: LookupItem & { submission: Submission };
  alreadyImported: boolean;
  checked: boolean;
  source: string;
  fetchedOn: string;
  onToggleSelect: (accession: string) => void;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}

function ClassCell({ submission }: { submission: Submission }) {
  if (!submission.class) return <span className="code-chip neutral" aria-label="No class">—</span>;
  return (
    <span className={`class-badge ${submission.class}`} title={CLASS_LABELS[submission.class]}>
      {CLASS_SHORT[submission.class]}
    </span>
  );
}

function Caption({ caseFile, submission, alreadyImported }: {
  caseFile: CaseFile;
  submission: Submission;
  alreadyImported: boolean;
}) {
  const match = compareConditions(caseFile.condition, submission.condition);
  return (
    <div className="row">
      <span className="t-caption">
        {submission.last_evaluated ?? 'Date unknown'} · {submission.review_status || 'Review status unknown'}
        {submission.class ? '' : ` · Unclassified: ${submission.classification || 'not provided'}`}
      </span>
      {match === 'different' ? (
        <span className="code-chip words panel-amber">Different condition · excluded from comparison</span>
      ) : (
        <span className="t-caption">{match === 'same' ? 'Same condition' : 'Condition unconfirmed'}</span>
      )}
      {alreadyImported ? <span className="code-chip words neutral">Already imported</span> : null}
    </div>
  );
}

export function ClinVarSubmissionRow(props: ClinVarSubmissionRowProps) {
  const { caseFile, item, alreadyImported } = props;
  const sub = item.submission;
  const [expanded, setExpanded] = useState(false);
  const disabled = alreadyImported || sub.class === null;

  return (
    <li className="clinvar-row">
      <input
        type="checkbox"
        checked={!disabled && props.checked}
        disabled={disabled}
        onChange={() => props.onToggleSelect(sub.accession)}
        aria-label={`Select ${sub.submitter} (${sub.accession}) for import`}
      />
      <ClassCell submission={sub} />
      <div className="stack-1">
        <strong>{sub.submitter}</strong>
        <Caption caseFile={caseFile} submission={sub} alreadyImported={alreadyImported} />
      </div>
      <div className="clinvar-row-end">
        <span className="t-code">{sub.accession}</span>
        <button
          id={`btn-expand-scv-${sub.accession}`}
          type="button"
          className="btn quiet sm"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? 'Hide details' : 'Details'}
        </button>
      </div>
      {expanded ? <ClinVarSubmissionDetails {...props} /> : null}
    </li>
  );
}
