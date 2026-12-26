import { useState, type ReactNode } from 'react';
import { useAdditionNote } from '../../hooks/useAdditionNote';
import { addObservation, MAX_OBSERVATIONS, removeObservation } from '../../lib/caseHelpers';
import type { CaseFile, Observation } from '../../lib/types';
import { ActionNoteLine, type ActionNote } from '../ActionNote';
import { IconBookmark, IconPlus, IconTrash } from '../Icons';
import { ObservationForm } from './ObservationForm';

interface ObservationSectionProps {
  caseFile: CaseFile;
  onChange: (next: CaseFile) => string | null | void;
}

function ObservationList({ observations, onRemove }: { observations: Observation[]; onRemove: (index: number) => void }) {
  if (observations.length === 0) return null;
  return (
    <div className="cv-card">
      <ul className="result-list">
        {observations.map((obs, idx) => (
          <li key={`${obs.source}-${idx}`} className="result-row">
            <span className="t-label">{obs.source}</span>
            <button id={`btn-remove-obs-${idx}`} type="button" className="btn quiet sm" onClick={() => onRemove(idx)}>
              <IconTrash size={14} />
              Remove
            </button>
            <div className="result-detail stack-1">
              <p className="t-body">{obs.finding}</p>
              <div className="row">
                <span className="t-caption">Origin: {obs.origin}</span>
                {(obs.codes ?? []).map((c) => (
                  <span key={c} className="code-chip neutral">{c}</span>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Children: the button that adds one. */
function NoObservations({ children }: { children: ReactNode }) {
  return (
    <div className="empty-state">
      <IconBookmark size={18} />
      <span className="empty-state-title">No observations kept yet</span>
      <span className="t-caption">
        Keep a finding from the sources above, or record a literature/case note without applying criteria.
      </span>
      {children}
    </div>
  );
}

function AddObservationButton({ open, disabled, onToggle }: { open: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <button id="btn-toggle-add-observation" type="button" className="btn secondary sm" aria-expanded={open} disabled={disabled} onClick={onToggle}>
      {open ? 'Cancel' : <><IconPlus size={14} />Add manual observation</>}
    </button>
  );
}

export function ObservationSection({ caseFile, onChange }: ObservationSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const observations = caseFile.review?.observations ?? [];
  const [note, setNote] = useAdditionNote<ActionNote>(observations.length);
  const atLimit = observations.length >= MAX_OBSERVATIONS;
  const empty = observations.length === 0 && !formOpen;

  function handleAdd(observation: Observation) {
    try {
      const rejected = onChange(addObservation(caseFile, observation));
      if (rejected) {
        setNote({ ok: false, message: rejected });
        return;
      }
      setFormOpen(false);
      setNote({ ok: true, message: 'Observation added. Criteria were not changed.' });
    } catch (err) {
      setNote({ ok: false, message: err instanceof Error ? err.message : 'Unable to save observation.' });
    }
  }

  const toggle = (
    <AddObservationButton
      open={formOpen}
      disabled={atLimit && !formOpen}
      onToggle={() => {
        setNote(null);
        setFormOpen((prev) => !prev);
      }}
    />
  );

  return (
    <div className="section">
      <div className="row between">
        <h2 className="t-heading">Observations ({observations.length})</h2>
        {empty ? null : toggle}
      </div>

      {empty ? (
        <NoObservations>{toggle}</NoObservations>
      ) : null}

      {formOpen ? <ObservationForm atLimit={atLimit} onSubmit={handleAdd} /> : null}
      <ActionNoteLine note={note} />
      <ObservationList observations={observations} onRemove={(index) => onChange(removeObservation(caseFile, index))} />
    </div>
  );
}
