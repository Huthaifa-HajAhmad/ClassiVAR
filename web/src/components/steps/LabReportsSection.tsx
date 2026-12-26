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

interface CaseReportsProps {
  caseFile: CaseFile;
  onChange: LabReportsSectionProps['onChange'];
  ruleStatus: string;
  clinvarVisible: boolean;
  onShowClinvar: () => void;
}

/** The reports already in the case, and the form that adds one by hand. */
function CaseReports({ caseFile, onChange, ruleStatus, clinvarVisible, onShowClinvar }: CaseReportsProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [saved, setSaved] = useAdditionNote<ActionNote>(caseFile.records.length);
  const manual = useManualLabReport(caseFile, onChange, () => {
    setFormOpen(false);
    setSaved({ ok: true, message: 'Lab report saved as a record for comparison.' });
  });
  const nothingShown = caseFile.records.length === 0 && !clinvarVisible && !formOpen;
  const toggleForm = () => {
    setSaved(null);
    setFormOpen((prev) => !prev);
  };
  const changeRecords = (next: CaseFile) => {
    setSaved(null);
    return onChange(next);
  };

  return (
    <div className="section">
      <div className="row between">
        <h2 className="t-heading">Lab reports ({caseFile.records.length})</h2>
        {nothingShown ? null : <ManualReportToggle open={formOpen} onToggle={toggleForm} />}
      </div>

      {nothingShown ? (
        <EmptyLabReports
          noClinvarId={caseFile.identity?.clinvar_variation === null}
          onShowClinvar={onShowClinvar}
          onShowForm={toggleForm}
        />
      ) : null}

      {formOpen ? (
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
  );
}

export function LabReportsSection(props: LabReportsSectionProps) {
  const { caseFile, onChange } = props;
  const checkedId = String(caseFile.identity?.clinvar_variation || '');
  const [localId, setLocalId] = useState(checkedId);
  const clinvarId = props.clinvarId ?? localId;
  const [lookupOpen, setLookupOpen] = useState(Boolean(clinvarId.trim()));
  const clinvarVisible = lookupOpen || Boolean(clinvarId.trim());
  const ruleStatus = props.ruleStatus || `UNVERIFIED rules v${caseFile.rule_set.version}`;

  return (
    <>
      <CaseReports
        caseFile={caseFile}
        onChange={onChange}
        ruleStatus={ruleStatus}
        clinvarVisible={clinvarVisible}
        onShowClinvar={() => setLookupOpen(true)}
      />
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
