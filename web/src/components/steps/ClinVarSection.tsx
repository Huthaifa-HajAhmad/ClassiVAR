import type { ClinVarImportPlan } from '../../lib/clinvarImport';
import type { CaseFile, LookupItem } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { RuleStatusPill } from '../RuleStatusPill';
import { ClinVarIdField } from './ClinVarIdField';
import { ClinVarSubmissionPanel } from './ClinVarSubmissionPanel';

interface ClinVarSectionProps {
  caseFile: CaseFile;
  clinvarId: string;
  checkedId: string;
  ruleStatus: string;
  onClinvarIdChange: (next: string) => void;
  onChange: (next: CaseFile) => string | null | void;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}

export function ClinVarSection(props: ClinVarSectionProps) {
  const { caseFile, onChange } = props;

  function importPlan(plan: ClinVarImportPlan): ActionNote {
    if (plan.records.length > 0) {
      const rejected = onChange({ ...caseFile, records: [...caseFile.records, ...plan.records] });
      if (rejected) return { ok: false, message: rejected };
    }
    return { ok: true, message: plan.summary };
  }

  return (
    <div className="section" id="clinvar-section">
      <div className="row between">
        <h2 className="t-heading">ClinVar submissions</h2>
        <RuleStatusPill status={props.ruleStatus} />
      </div>
      <p className="t-caption">Classes as the labs reported them. ClassiVAR does not score them.</p>
      <ClinVarIdField
        value={props.clinvarId}
        checkedId={props.checkedId}
        hasImportedRecords={caseFile.records.some((r) => Boolean(r.source))}
        onChange={props.onClinvarIdChange}
      />
      <ClinVarSubmissionPanel
        caseFile={caseFile}
        clinvarId={props.clinvarId}
        onImportPlan={importPlan}
        onKeepLookup={props.onKeepLookup}
      />
    </div>
  );
}
