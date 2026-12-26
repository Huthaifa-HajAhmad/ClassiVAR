import { useState } from 'react';
import { useAdditionNote } from '../../hooks/useAdditionNote';
import { useManualLabReport } from '../../hooks/useManualLabReport';
import { MAX_RECORDS } from '../../lib/caseHelpers';
import type { CaseFile, LookupItem } from '../../lib/types';
import { ActionNoteLine, type ActionNote } from '../ActionNote';
import { IconPlus } from '../Icons';
import { ClinVarSection } from './ClinVarSection';
import { EmptyLabReports } from './EmptyLabReports';
import { ManualLabReportForm } from './ManualLabReportForm';
import { SavedLabRecords } from './SavedLabRecords';

interface LabReportsSectionProps {
  caseFile: CaseFile;
  onChange: (next: CaseFile) => string | null | void;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
  clinvarId?: string;
  onClinvarIdChange?: (next: string) => void;
  ruleStatus?: string;
}

function ManualReportToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button id="btn-toggle-manual-lab" type="button" className="btn secondary sm" aria-expanded={open} onClick={onToggle}>
      {open ? 'Cancel' : <><IconPlus size={14} />Add manual lab report</>}
    </button>
  );
}

export function LabReportsSection(props: LabReportsSectionProps) {
  const { caseFile, onChange } = props;
  const checkedId = caseFile.identity?.clinvar_variation ? String(caseFile.identity.clinvar_variation) : '';
  const [localId, setLocalId] = useState(checkedId);
  const clinvarId = props.clinvarId ?? localId;
  const [showClinvarLookup, setShowClinvarLookup] = useState(Boolean(clinvarId.trim()));
  const [showManualForm, setShowManualForm] = useState(false);
  const [saved, setSaved] = useAdditionNote<ActionNote>(caseFile.records.length);
  const manual = useManualLabReport(caseFile, onChange, () => {
    setShowManualForm(false);
    setSaved({ ok: true, message: 'Lab report saved as a record for comparison.' });
  });

  const clinvarVisible = showClinvarLookup || Boolean(clinvarId.trim());
  const isPureEmpty = caseFile.records.length === 0 && !clinvarVisible && !showManualForm;
  const ruleStatus = props.ruleStatus || `UNVERIFIED rules v${caseFile.rule_set.version}`;
  const toggleForm = () => {
    setSaved(null);
    setShowManualForm((prev) => !prev);
  };

  const changeRecords = (next: CaseFile) => {
    setSaved(null);
    return onChange(next);
  };

  return (
    <>
      <div className="section">
        <div className="row between">
          <h2 className="t-heading">Lab reports ({caseFile.records.length})</h2>
          {isPureEmpty ? null : <ManualReportToggle open={showManualForm} onToggle={toggleForm} />}
        </div>

        {isPureEmpty ? (
          <EmptyLabReports
            noClinvarId={caseFile.identity?.clinvar_variation === null}
            onShowClinvar={() => setShowClinvarLookup(true)}
            onShowForm={toggleForm}
          />
        ) : null}

        {showManualForm ? (
          <ManualLabReportForm
            draft={manual.draft}
            error={manual.error}
            atLimit={caseFile.records.length >= MAX_RECORDS}
            onChange={manual.change}
            onSubmit={manual.submit}
          />
        ) : null}
        <ActionNoteLine note={saved} />
        <SavedLabRecords caseFile={caseFile} onChange={changeRecords} ruleStatus={ruleStatus} />
      </div>

      {clinvarVisible ? (
        <ClinVarSection
          caseFile={caseFile}
          clinvarId={clinvarId}
          checkedId={checkedId}
          ruleStatus={ruleStatus}
          onClinvarIdChange={props.onClinvarIdChange ?? setLocalId}
          onChange={onChange}
          onKeepLookup={props.onKeepLookup}
        />
      ) : null}
    </>
  );
}
