import { useLookupRun, type FoundResponse } from '../../hooks/useLookupRun';
import { formatLookupAge } from '../../lib/api';
import type { ClinVarImportPlan } from '../../lib/clinvarImport';
import type { CaseFile, LookupItem, Submission } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { LookupProblems, LookupRunButton } from '../LookupControls';
import { ClinVarPlainItemList } from './ClinVarPlainItemList';
import { ClinVarSubmissionList } from './ClinVarSubmissionList';

interface ClinVarSubmissionPanelProps {
  caseFile: CaseFile;
  clinvarId: string;
  onImportPlan: (plan: ClinVarImportPlan) => ActionNote;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}

export function ClinVarSubmissionPanel(props: ClinVarSubmissionPanelProps) {
  return <ClinVarSubmissionPanelInner key={props.clinvarId.trim()} {...props} />;
}

function Submissions({ response, ...props }: ClinVarSubmissionPanelProps & { response: FoundResponse }) {
  const structured = response.data.filter(
    (item): item is LookupItem & { submission: Submission } => Boolean(item.submission),
  );
  const shared = {
    caseFile: props.caseFile,
    source: response.source,
    fetchedOn: response.fetched_on,
    onKeepLookup: props.onKeepLookup,
  };
  if (response.data.length === 0) {
    return <p className="t-body muted">ClinVar returned no submissions for this variation ID.</p>;
  }
  if (structured.length === 0) return <ClinVarPlainItemList {...shared} items={response.data} />;
  return <ClinVarSubmissionList {...shared} items={structured} onImportPlan={props.onImportPlan} />;
}

function sourceLine(response: FoundResponse | null, retrievedAtMs: number | undefined): string {
  if (!response) return 'Lists what each lab submitted for this variation ID.';
  const age = retrievedAtMs === undefined ? '' : ` · ${formatLookupAge(retrievedAtMs)}`;
  return `Source: ${response.source} · Retrieved ${response.fetched_on}${age}`;
}

function ClinVarSubmissionPanelInner(props: ClinVarSubmissionPanelProps) {
  const { entry, loading, failure, validationError, run } = useLookupRun(
    'clinvar', props.clinvarId, undefined, undefined, true,
  );
  const response = failure ? null : (entry?.response ?? null);

  return (
    <div className="cv-card" id="lookup-card-clinvar">
      <div className="row between">
        <span className="t-caption">{sourceLine(response, entry?.retrievedAtMs)}</span>
        <LookupRunButton id="clinvar" label="Check ClinVar" busy={loading} refresh={Boolean(response)} onRun={run} />
      </div>
      <LookupProblems id="clinvar" validationError={validationError} failure={failure} busy={loading} onRun={run} />
      {response ? <Submissions {...props} response={response} /> : null}
    </div>
  );
}
