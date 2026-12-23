import { useState } from 'react';
import {
  compareConditions,
  MAX_OBSERVATION_CHARS,
  MAX_REVIEW_ENTRIES,
  MAX_REVIEW_NAME_CHARS,
} from '../../lib/caseHelpers';
import {
  clinvarAccessionUrl,
  formatInheritanceLabel,
  pubmedUrl,
} from '../../lib/clinvarImport';
import { CLASS_SHORT } from '../../lib/format';
import type { Condition, SavedRecord } from '../../lib/types';
import { RuleStatusPill } from '../RuleStatusPill';

interface SavedLabRecordCardProps {
  record: SavedRecord;
  index: number;
  caseCondition: Condition | null | undefined;
  ruleStatus: string;
  reconstructedNoteCount: number;
  atObservationLimit?: boolean;
  onRemove: (index: number) => void;
  onSaveReconstruction: (index: number, finding: string, codes: string[]) => boolean | void;
}

export function SavedLabRecordCard({
  record: rec,
  index: idx,
  caseCondition,
  ruleStatus,
  reconstructedNoteCount,
  atObservationLimit = false,
  onRemove,
  onSaveReconstruction,
}: SavedLabRecordCardProps) {
  const [showProv, setShowProv] = useState(false);
  const [isReconstructing, setIsReconstructing] = useState(false);
  const [reconText, setReconText] = useState('');
  const [reconCodes, setReconCodes] = useState('');
  const [reconConfirmed, setReconConfirmed] = useState(false);

  const match = compareConditions(caseCondition, rec.condition);
  const matchText =
    match === 'same'
      ? 'Same condition'
      : match === 'different'
        ? 'Different condition (MONDO IDs differ) · excluded from comparison'
        : 'Check condition';
  const accessionHref = rec.source?.accession
    ? clinvarAccessionUrl(rec.source.accession)
    : null;

  function handleSaveReconstruction() {
    if (!reconText.trim() || !reconConfirmed || atObservationLimit) return;
    const codes = reconCodes
      .split(/[,\s]+/)
      .map((c) => c.trim().toUpperCase().slice(0, MAX_REVIEW_NAME_CHARS))
      .filter(Boolean)
      .slice(0, MAX_REVIEW_ENTRIES);
    if (onSaveReconstruction(idx, reconText.trim().slice(0, MAX_OBSERVATION_CHARS), codes) === false) return;
    setIsReconstructing(false);
    setReconText('');
    setReconCodes('');
    setReconConfirmed(false);
  }

  return (
    <div className="cv-card">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: '6px' }}>
          {rec.class ? (
            <span className={`class-badge ${rec.class}`}>{CLASS_SHORT[rec.class]}</span>
          ) : (
            <span className="code-chip neutral">?</span>
          )}
          <strong>{rec.label}</strong>
          <span className="t-caption t-figure">{rec.year ?? 'Date unknown'}</span>
          <RuleStatusPill status={ruleStatus} />
          {rec.source?.accession ? (
            accessionHref ? (
              <a
                href={accessionHref}
                target="_blank"
                rel="noopener noreferrer"
                className="code-chip neutral"
              >
                {rec.source.accession}
              </a>
            ) : (
              <span className="code-chip neutral">{rec.source.accession}</span>
            )
          ) : null}
        </div>

        <div className="row" style={{ gap: '6px' }}>
          {rec.source ? (
            <button
              id={`btn-record-provenance-${idx}`}
              type="button"
              className="btn quiet sm"
              aria-expanded={showProv}
              onClick={() => setShowProv((prev) => !prev)}
            >
              {showProv ? 'Hide provenance' : 'Provenance'}
            </button>
          ) : null}
          <button
            id={`btn-reconstruct-record-${idx}`}
            type="button"
            className="btn quiet sm"
            aria-expanded={isReconstructing}
            onClick={() => {
              setIsReconstructing((prev) => !prev);
              setReconText('');
              setReconCodes('');
              setReconConfirmed(false);
            }}
          >
            Reconstruct rationale…
          </button>
          <button
            id={`btn-remove-record-${idx}`}
            type="button"
            className="btn quiet sm"
            onClick={() => onRemove(idx)}
          >
            Remove
          </button>
        </div>
      </div>

      <div className="row" style={{ flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
        <span className="t-caption">{matchText}</span>
        {rec.condition?.name ? <span className="t-caption">Condition: {rec.condition.name}</span> : null}
        {rec.condition?.mondo ? <span className="code-chip neutral">{rec.condition.mondo}</span> : null}
        {rec.condition ? (
          <span className="t-caption">
            Inheritance: {formatInheritanceLabel(rec.condition.inheritance)}
          </span>
        ) : null}
      </div>

      {rec.source ? (
        <div className="row" style={{ flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
          <span className="t-caption">Review status: {rec.source.review_status || 'Unknown'}</span>
          <span className="t-caption">Imported {rec.source.imported_on}</span>
          {rec.source.stated_criteria ? (
            <span className="t-caption">
              Lab-stated codes (text only, not counted):{' '}
              <span className="t-code">{rec.source.stated_criteria}</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="t-caption" style={{ marginTop: '4px' }}>
        {rec.criteria.length > 0
          ? `${rec.criteria.length} recorded criteria on this report.`
          : 'No criteria reconstructed — lab text is never counted automatically.'}
        {reconstructedNoteCount > 0
          ? ` ${reconstructedNoteCount} curator reconstruction note${reconstructedNoteCount === 1 ? '' : 's'} saved.`
          : ''}
      </div>

      {showProv && rec.source ? (
        <div
          className="cv-sunken"
          style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}
        >
          <div className="t-caption">
            <strong>Evaluated:</strong> {rec.source.last_evaluated ?? 'Date unknown'} ·{' '}
            <strong>Imported:</strong> {rec.source.imported_on}
          </div>
          <div className="t-caption" style={{ whiteSpace: 'pre-wrap' }}>
            <strong>Original narrative:</strong> {rec.source.narrative || 'No narrative provided.'}
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: '6px' }}>
            <span className="t-caption">
              <strong>Citations:</strong>
            </span>
            {rec.source.pubmed_ids.length === 0 ? (
              <span className="t-caption">None cited</span>
            ) : (
              rec.source.pubmed_ids.map((pmid) => {
                const href = pubmedUrl(pmid);
                return href ? (
                  <a
                    key={pmid}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="code-chip neutral"
                  >
                    PMID {pmid}
                  </a>
                ) : null;
              })
            )}
          </div>
        </div>
      ) : null}

      {isReconstructing ? (
        <div
          className="cv-sunken"
          style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}
        >
          <span className="t-label">Explicit curator reconstruction</span>
          <p className="t-caption">
            Record your own interpretation of this lab&apos;s report. Original ClinVar text stays
            preserved, and this reconstruction never counts toward today&apos;s class.
          </p>
          <div className="field">
            <label htmlFor={`recon-text-${idx}`} className="t-label">
              Reconstructed rationale
            </label>
            <textarea
              id={`recon-text-${idx}`}
              className="textarea"
              value={reconText}
              onChange={(e) => setReconText(e.target.value)}
              placeholder="Summarize the evidence the lab described and any gaps..."
              aria-label="Reconstructed rationale"
              maxLength={MAX_OBSERVATION_CHARS}
            />
          </div>
          <div className="field">
            <label htmlFor={`recon-codes-${idx}`} className="t-label">
              Reference criterion codes (optional, not counted)
            </label>
            <input
              id={`recon-codes-${idx}`}
              className="input t-code"
              type="text"
              value={reconCodes}
              onChange={(e) => setReconCodes(e.target.value)}
              placeholder="e.g. PVS1, PS4"
              aria-label="Reference criterion codes (not counted)"
            />
          </div>
          <label className="row" style={{ gap: '8px', alignItems: 'center', cursor: 'pointer' }}>
            <input
              id={`recon-confirm-${idx}`}
              type="checkbox"
              checked={reconConfirmed}
              onChange={(e) => setReconConfirmed(e.target.checked)}
            />
            <span className="t-caption">
              I am recording a curator reconstruction for this lab report (does not count toward
              today&apos;s classification).
            </span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end', gap: '6px' }}>
            <button
              id={`btn-cancel-reconstruction-${idx}`}
              type="button"
              className="btn quiet sm"
              onClick={() => setIsReconstructing(false)}
            >
              Cancel
            </button>
            <button
              id={`btn-save-reconstruction-${idx}`}
              type="button"
              className="btn primary sm"
              disabled={!reconText.trim() || !reconConfirmed || atObservationLimit}
              onClick={handleSaveReconstruction}
            >
              Save reconstruction
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
