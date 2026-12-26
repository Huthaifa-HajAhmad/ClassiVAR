import { useState } from 'react';
import {
  MAX_OBSERVATION_CHARS,
  MAX_OBSERVATIONS,
  MAX_REVIEW_ENTRIES,
  MAX_REVIEW_NAME_CHARS,
} from '../../lib/caseHelpers';
import type { Observation, Origin } from '../../lib/types';

interface ObservationFormProps {
  atLimit: boolean;
  onSubmit: (observation: Observation) => void;
}

const EMPTY = { source: '', finding: '', reason: '', codes: '', origin: 'documented' as Origin };

function TextField({ id, label, name, placeholder, value, code, onChange }: {
  id: string;
  label: string;
  name: string;
  placeholder: string;
  value: string;
  code?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field-stack">
      <label htmlFor={id} className="t-label">{label}</label>
      <input
        id={id}
        className={code ? 'input t-code' : 'input'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={name}
        maxLength={MAX_OBSERVATION_CHARS}
      />
    </div>
  );
}

function toObservation(draft: typeof EMPTY): Observation {
  return {
    source: draft.source.trim() || 'Curator note',
    finding: draft.finding,
    reason: draft.reason,
    origin: draft.origin,
    verified: false,
    codes: draft.codes
      .split(/[,\s]+/)
      .map((s) => s.trim().toUpperCase().slice(0, MAX_REVIEW_NAME_CHARS))
      .filter(Boolean)
      .slice(0, MAX_REVIEW_ENTRIES),
    report: null,
  };
}

export function ObservationForm({ atLimit, onSubmit }: ObservationFormProps) {
  const [draft, setDraft] = useState(EMPTY);
  const set = (patch: Partial<typeof EMPTY>) => setDraft((prev) => ({ ...prev, ...patch }));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (draft.finding.trim() && !atLimit) onSubmit(toObservation(draft));
  }

  return (
    <form className="cv-card" onSubmit={handleSubmit}>
      <span className="t-label">Add observation</span>
      <div className="form-grid">
        <TextField id="obs-source" label="Source" name="Observation source" placeholder="e.g. Literature PMID 12059893" value={draft.source} onChange={(source) => set({ source })} />
        <div className="field-stack">
          <label htmlFor="obs-origin" className="t-label">Origin</label>
          <select id="obs-origin" className="select" value={draft.origin} onChange={(e) => set({ origin: e.target.value as Origin })} aria-label="Observation origin">
            <option value="documented">Documented</option>
            <option value="reconstructed">Reconstructed</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>
      </div>
      <div className="field-stack">
        <label htmlFor="obs-finding" className="t-label">Finding</label>
        <textarea id="obs-finding" className="textarea" value={draft.finding} onChange={(e) => set({ finding: e.target.value })} placeholder="Describe the observation clearly (do not enter patient identifiers)." aria-label="Observation finding" maxLength={MAX_OBSERVATION_CHARS} />
      </div>
      <div className="form-grid">
        <TextField id="obs-reason" label="Reason / notes" name="Observation reason or notes" placeholder="Optional note (no patient identifiers)" value={draft.reason} onChange={(reason) => set({ reason })} />
        <TextField id="obs-codes" label="Related codes (text)" name="Related criterion codes as reference text" placeholder="e.g. PS3, PM2 (reference only)" value={draft.codes} code onChange={(codes) => set({ codes })} />
      </div>
      <div className="row end">
        <button id="btn-add-observation" type="submit" className="btn secondary sm" disabled={atLimit}>
          {atLimit ? `Limit reached (${MAX_OBSERVATIONS})` : 'Keep observation'}
        </button>
      </div>
    </form>
  );
}
