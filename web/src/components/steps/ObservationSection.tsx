import { useState } from 'react';
import {
  addObservation,
  MAX_OBSERVATION_CHARS,
  MAX_OBSERVATIONS,
  MAX_REVIEW_ENTRIES,
  MAX_REVIEW_NAME_CHARS,
  removeObservation,
} from '../../lib/caseHelpers';
import type { CaseFile, Origin } from '../../lib/types';
import { IconBookmark, IconPlus, IconTrash } from '../Icons';

interface ObservationSectionProps {
  caseFile: CaseFile;
  onChange: (next: CaseFile) => string | null | void;
  onFeedback: (message: string) => void;
}

export function ObservationSection({ caseFile, onChange, onFeedback }: ObservationSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [source, setSource] = useState('');
  const [finding, setFinding] = useState('');
  const [reason, setReason] = useState('');
  const [codesText, setCodesText] = useState('');
  const [origin, setOrigin] = useState<Origin>('documented');

  const observations = caseFile.review?.observations ?? [];
  const atLimit = observations.length >= MAX_OBSERVATIONS;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!finding.trim() || atLimit) return;
    const codes = codesText
      .split(/[,\s]+/)
      .map((s) => s.trim().toUpperCase().slice(0, MAX_REVIEW_NAME_CHARS))
      .filter(Boolean)
      .slice(0, MAX_REVIEW_ENTRIES);
    try {
      const next = addObservation(caseFile, {
        source: source.trim() || 'Curator note',
        finding,
        reason,
        origin,
        verified: false,
        codes,
        report: null,
      });
      if (onChange(next)) return;
      setSource('');
      setFinding('');
      setReason('');
      setCodesText('');
      setFormOpen(false);
      onFeedback('Observation added. Criteria were not changed.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Unable to save observation.');
    }
  }

  return (
    <div className="section">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <h2 className="t-heading">Observations ({observations.length})</h2>
        {observations.length > 0 || formOpen ? (
          <button
            id="btn-toggle-add-observation"
            type="button"
            className="btn secondary sm"
            aria-expanded={formOpen}
            disabled={atLimit && !formOpen}
            onClick={() => setFormOpen((prev) => !prev)}
          >
            {formOpen ? 'Cancel' : <><IconPlus size={14} />Add manual observation</>}
          </button>
        ) : null}
      </div>

      {observations.length === 0 && !formOpen ? (
        <div className="empty-state">
          <IconBookmark size={18} />
          <span className="empty-state-title">No observations kept yet</span>
          <span className="t-caption">
            Keep a finding from the sources above, or record a literature/case note without applying criteria.
          </span>
          <button
            id="btn-toggle-add-observation"
            type="button"
            className="btn secondary sm"
            onClick={() => setFormOpen(true)}
          >
            <IconPlus size={14} />
            Add manual observation
          </button>
        </div>
      ) : null}

      {formOpen ? (
        <form className="cv-card" onSubmit={handleSubmit}>
          <span className="t-label">Add observation</span>
          <div className="field-grid-2">
            <div className="field-stack">
              <label htmlFor="obs-source" className="t-label">Source</label>
              <input
                id="obs-source"
                className="input"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. Literature PMID 12059893"
                aria-label="Observation source"
              />
            </div>
            <div className="field-stack">
              <label htmlFor="obs-origin" className="t-label">Origin</label>
              <select
                id="obs-origin"
                className="select"
                value={origin}
                onChange={(e) => setOrigin(e.target.value as Origin)}
                aria-label="Observation origin"
              >
                <option value="documented">Documented</option>
                <option value="reconstructed">Reconstructed</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
          </div>
          <div className="field-stack">
            <label htmlFor="obs-finding" className="t-label">Finding</label>
            <textarea
              id="obs-finding"
              className="textarea"
              value={finding}
              onChange={(e) => setFinding(e.target.value)}
              placeholder="Describe the observation clearly (do not enter patient identifiers)."
              aria-label="Observation finding"
              maxLength={MAX_OBSERVATION_CHARS}
            />
          </div>
          <div className="field-grid-2">
            <div className="field-stack">
              <label htmlFor="obs-reason" className="t-label">Reason / notes</label>
              <input
                id="obs-reason"
                className="input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Optional note (no patient identifiers)"
                aria-label="Observation reason or notes"
                maxLength={MAX_OBSERVATION_CHARS}
              />
            </div>
            <div className="field-stack">
              <label htmlFor="obs-codes" className="t-label">Related codes (text)</label>
              <input
                id="obs-codes"
                className="input t-code"
                value={codesText}
                onChange={(e) => setCodesText(e.target.value)}
                placeholder="e.g. PS3, PM2 (reference only)"
                aria-label="Related criterion codes as reference text"
              />
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button id="btn-add-observation" type="submit" className="btn secondary sm" disabled={atLimit}>
              {atLimit ? `Limit reached (${MAX_OBSERVATIONS})` : 'Keep observation'}
            </button>
          </div>
        </form>
      ) : null}

      {observations.map((obs, idx) => (
        <div key={`${obs.source}-${idx}`} className="cv-card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="t-label">{obs.source}</span>
            <button
              id={`btn-remove-obs-${idx}`}
              type="button"
              className="btn quiet sm"
              onClick={() => onChange(removeObservation(caseFile, idx))}
            >
              <IconTrash size={14} />
              Remove
            </button>
          </div>
          <p className="t-body">{obs.finding}</p>
          <div className="row">
            <span className="t-caption">Origin: {obs.origin}</span>
            {(obs.codes ?? []).map((c) => (
              <span key={c} className="code-chip neutral">{c}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
