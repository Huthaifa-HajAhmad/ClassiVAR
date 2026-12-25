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
import { CLASS_LABELS } from '../../lib/format';
import type { CaseFile, ClassKey, LookupItem } from '../../lib/types';
import { IconFolderOpen, IconPlus, IconSearch } from '../Icons';
import { ClinVarSubmissionPanel } from './ClinVarSubmissionPanel';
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
  const [labName, setLabName] = useState('');
  const [labYear, setLabYear] = useState(String(new Date().getUTCFullYear()));
  const [labClass, setLabClass] = useState<ClassKey | ''>('');
  const [labCondition, setLabCondition] = useState('');

  const clinvarMismatch = Boolean(checkedClinvarId && clinvarId.trim() !== checkedClinvarId);
  const hasImportedRecords = caseFile.records.some((r) => Boolean(r.source));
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
    if (!labName.trim() || atRecordLimit) return;
    const yearNum = Number(labYear);
    if (labYear.trim() && !(Number.isInteger(yearNum) && yearNum >= MIN_YEAR && yearNum <= MAX_YEAR)) {
      onFeedback(`Enter a report year between ${MIN_YEAR} and ${MAX_YEAR}, or leave it empty if it is unknown.`);
      return;
    }
    try {
      const next = addRecord(caseFile, {
        label: labName.trim().slice(0, MAX_LAB_CHARS),
        year: labYear.trim() ? yearNum : null,
        class: labClass || null,
        condition: labCondition.trim()
          ? { name: labCondition.trim().slice(0, MAX_CONDITION_CHARS), inheritance: 'unknown' }
          : null,
        criteria: [],
      });
      if (onChange(next)) return;
      setLabName('');
      setLabCondition('');
      setLabClass('');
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
        <div className="empty-state">
          <IconFolderOpen size={18} />
          <span className="empty-state-title">
            {caseFile.identity && caseFile.identity.clinvar_variation === null
              ? 'No ClinVar variation ID was reported for this allele'
              : 'No lab reports in this case yet'}
          </span>
          <span className="t-caption">
            Enter a ClinVar variation ID to browse structured SCV submissions, or add a prior lab report manually.
          </span>
          <div className="row" style={{ gap: '8px', justifyContent: 'center' }}>
            <button
              id="btn-show-clinvar-lookup"
              type="button"
              className="btn secondary sm"
              onClick={() => setShowClinvarLookup(true)}
            >
              <IconSearch size={14} />
              Look up ClinVar ID
            </button>
            <button
              id="btn-toggle-manual-lab"
              type="button"
              className="btn quiet sm"
              onClick={() => setShowManualForm(true)}
            >
              <IconPlus size={14} />
              Add manual lab report
            </button>
          </div>
        </div>
      ) : null}

      {clinvarVisible ? (
        <>
          <div className="field">
            <label htmlFor="clinvar-id-input" className="t-label">ClinVar variation ID</label>
            <input
              id="clinvar-id-input"
              className="input t-code"
              type="text"
              value={clinvarId}
              onChange={(e) => setClinvarId(e.target.value)}
              placeholder="e.g. 65979"
              aria-label="Numeric ClinVar variation ID"
            />
          </div>

          {clinvarMismatch ? (
            <div className="notice warning" role="note">
              <span>
                The ClinVar variation ID ({clinvarId.trim() || 'empty'}) differs from the checked
                variant&apos;s ClinVar ID ({checkedClinvarId}).
                {hasImportedRecords
                  ? ' Earlier imported ClinVar records remain in the case for your review; remove any from a previous variant manually.'
                  : ''}
              </span>
              <div className="row">
                <button
                  id="btn-sync-clinvar-id"
                  type="button"
                  className="btn secondary sm"
                  onClick={() => setClinvarId(checkedClinvarId)}
                >
                  Use checked variant ID ({checkedClinvarId})
                </button>
              </div>
            </div>
          ) : null}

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
        <form className="cv-card" onSubmit={handleAddRecord}>
          <span className="t-label">Add lab report for comparison</span>
          <div className="field-grid-2">
            <div className="field-stack">
              <label htmlFor="lab-name-input" className="t-label">Lab or panel</label>
              <input
                id="lab-name-input"
                className="input"
                value={labName}
                onChange={(e) => setLabName(e.target.value)}
                placeholder="e.g. ClinGen Congenital Myopathies VCEP"
                aria-label="Lab or panel name"
                maxLength={MAX_LAB_CHARS}
              />
            </div>
            <div className="field-stack">
              <label htmlFor="lab-year-input" className="t-label">Year</label>
              <input
                id="lab-year-input"
                className="input t-figure"
                type="number"
                min={MIN_YEAR}
                max={MAX_YEAR}
                value={labYear}
                onChange={(e) => setLabYear(e.target.value)}
                aria-label="Report year"
              />
            </div>
            <div className="field-stack">
              <label htmlFor="lab-class-select" className="t-label">Reported class</label>
              <select
                id="lab-class-select"
                className="select"
                value={labClass}
                onChange={(e) => setLabClass(e.target.value as ClassKey | '')}
                aria-label="Reported classification"
              >
                <option value="">Not stated</option>
                {(Object.keys(CLASS_LABELS) as ClassKey[]).map((key) => (
                  <option key={key} value={key}>{CLASS_LABELS[key]}</option>
                ))}
              </select>
            </div>
            <div className="field-stack">
              <label htmlFor="lab-condition-input" className="t-label">Condition (optional)</label>
              <input
                id="lab-condition-input"
                className="input"
                value={labCondition}
                onChange={(e) => setLabCondition(e.target.value)}
                placeholder="Condition named by the lab"
                aria-label="Lab report condition"
                maxLength={MAX_CONDITION_CHARS}
              />
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button id="btn-add-record" type="submit" className="btn secondary sm" disabled={atRecordLimit}>
              {atRecordLimit ? `Limit reached (${MAX_RECORDS})` : 'Add report'}
            </button>
          </div>
        </form>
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
