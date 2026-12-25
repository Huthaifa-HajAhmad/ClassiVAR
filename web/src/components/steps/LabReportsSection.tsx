import { useState } from 'react';
import {
  addObservation,
  addRecord,
  MAX_CONDITION_CHARS,
  MAX_LAB_CHARS,
  MAX_OBSERVATIONS,
  MAX_RECORDS,
  MAX_YEAR,
  MIN_YEAR,
  removeRecord,
} from '../../lib/caseHelpers';
import type { ClinVarImportPlan } from '../../lib/clinvarImport';
import type { CaseFile, LookupItem } from '../../lib/types';
import { IconPlus } from '../Icons';
import { ClinVarIdField } from './ClinVarIdField';
import { ClinVarSubmissionPanel } from './ClinVarSubmissionPanel';
import { EmptyLabReports } from './EmptyLabReports';
import { ManualLabReportForm, type LabReportDraft } from './ManualLabReportForm';
import { SavedLabRecordCard } from './SavedLabRecordCard';

interface LabReportsSectionProps {
  caseFile: CaseFile;
  onChange: (next: CaseFile) => string | null | void;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => void;
  onFeedback: (message: string) => void;
  clinvarId?: string;
  onClinvarIdChange?: (next: string) => void;
  ruleStatus?: string;
}

export function LabReportsSection({
  caseFile,
  onChange,
  onKeepLookup,
  onFeedback,
  clinvarId: controlledClinvarId,
  onClinvarIdChange,
  ruleStatus,
}: LabReportsSectionProps) {
  const effectiveRuleStatus = ruleStatus || `UNVERIFIED rules v${caseFile.rule_set.version}`;
  const checkedClinvarId = caseFile.identity?.clinvar_variation ? String(caseFile.identity.clinvar_variation) : '';
  const [localClinvarId, setLocalClinvarId] = useState(checkedClinvarId);
  const clinvarId = controlledClinvarId ?? localClinvarId;
  const setClinvarId = onClinvarIdChange ?? setLocalClinvarId;
  const [showClinvarLookup, setShowClinvarLookup] = useState(Boolean(clinvarId.trim()));
  const [showManualForm, setShowManualForm] = useState(false);
  const [draft, setDraft] = useState<LabReportDraft>(() => ({
    name: '',
    year: String(new Date().getUTCFullYear()),
    class: '',
    condition: '',
  }));

  const atRecordLimit = caseFile.records.length >= MAX_RECORDS;
  const atObservationLimit = (caseFile.review?.observations?.length ?? 0) >= MAX_OBSERVATIONS;
  const clinvarVisible = showClinvarLookup || Boolean(clinvarId.trim());
  const isPureEmpty = caseFile.records.length === 0 && !clinvarVisible && !showManualForm;

  function handleImportPlan(plan: ClinVarImportPlan): boolean {
    if (plan.records.length > 0) {
      if (onChange({ ...caseFile, records: [...caseFile.records, ...plan.records] })) return false;
    }
    onFeedback(plan.summary);
    return true;
  }

  function handleAddRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || atRecordLimit) return;
    const yearNum = Number(draft.year);
    if (draft.year.trim() && !(Number.isInteger(yearNum) && yearNum >= MIN_YEAR && yearNum <= MAX_YEAR)) {
      onFeedback(`Enter a report year between ${MIN_YEAR} and ${MAX_YEAR}, or leave it empty if it is unknown.`);
      return;
    }
    try {
      const next = addRecord(caseFile, {
        label: draft.name.trim().slice(0, MAX_LAB_CHARS),
        year: draft.year.trim() ? yearNum : null,
        class: draft.class || null,
        condition: draft.condition.trim()
          ? { name: draft.condition.trim().slice(0, MAX_CONDITION_CHARS), inheritance: 'unknown' }
          : null,
        criteria: [],
      });
      if (onChange(next)) return;
      setDraft((prev) => ({ ...prev, name: '', condition: '', class: '' }));
      setShowManualForm(false);
      onFeedback('Lab report saved as a record for comparison.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to save lab report.');
    }
  }

  function handleSaveReconstruction(idx: number, finding: string, codes: string[]): boolean {
    const rec = caseFile.records[idx];
    if (!rec || atObservationLimit) return false;
    const sourceLabel = rec.source?.accession
      ? `${rec.label} (${rec.source.accession})`
      : rec.label;
    try {
      const next = addObservation(caseFile, {
        source: sourceLabel,
        finding,
        reason: 'Explicit curator reconstruction of an earlier lab report; not counted toward today.',
        origin: 'reconstructed',
        verified: false,
        codes,
        report: idx,
      });
      if (onChange(next)) return false;
      onFeedback(`Saved curator reconstruction note for ${rec.label}. Today's counted criteria were not changed.`);
      return true;
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to save reconstruction note.');
      return false;
    }
  }

  return (
    <div className="section">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <h2 className="t-heading">Lab reports ({caseFile.records.length})</h2>
        {!isPureEmpty ? (
          <button
            id="btn-toggle-manual-lab"
            type="button"
            className="btn secondary sm"
            aria-expanded={showManualForm}
            onClick={() => setShowManualForm((prev) => !prev)}
          >
            {showManualForm ? 'Cancel' : <><IconPlus size={14} />Add manual lab report</>}
          </button>
        ) : null}
      </div>

      {isPureEmpty ? (
        <EmptyLabReports
          noClinvarId={caseFile.identity?.clinvar_variation === null}
          onShowClinvar={() => setShowClinvarLookup(true)}
          onShowForm={() => setShowManualForm(true)}
        />
      ) : null}

      {clinvarVisible ? (
        <>
          <ClinVarIdField
            value={clinvarId}
            checkedId={checkedClinvarId}
            hasImportedRecords={caseFile.records.some((r) => Boolean(r.source))}
            onChange={setClinvarId}
          />

          <ClinVarSubmissionPanel
            caseFile={caseFile}
            clinvarId={clinvarId}
            ruleStatus={effectiveRuleStatus}
            onImportPlan={handleImportPlan}
            onKeepLookup={onKeepLookup}
          />
        </>
      ) : null}

      {showManualForm ? (
        <ManualLabReportForm
          draft={draft}
          atLimit={atRecordLimit}
          onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSubmit={handleAddRecord}
        />
      ) : null}

      {caseFile.records.map((rec, idx) => {
        const linkedCount = (caseFile.review?.observations ?? []).filter(
          (obs) => obs.report === idx && obs.origin === 'reconstructed',
        ).length;
        return (
          <SavedLabRecordCard
            key={`${rec.label}-${rec.source?.accession ?? idx}`}
            record={rec}
            index={idx}
            caseCondition={caseFile.condition}
            ruleStatus={effectiveRuleStatus}
            reconstructedNoteCount={linkedCount}
            atObservationLimit={atObservationLimit}
            onRemove={(i) => onChange(removeRecord(caseFile, i))}
            onSaveReconstruction={handleSaveReconstruction}
          />
        );
      })}
    </div>
  );
}
