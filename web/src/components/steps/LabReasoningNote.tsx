import { useState } from 'react';
import {
  MAX_OBSERVATION_CHARS,
  MAX_REVIEW_ENTRIES,
  MAX_REVIEW_NAME_CHARS,
} from '../../lib/caseHelpers';

interface LabReasoningNoteProps {
  index: number;
  atObservationLimit: boolean;
  onCancel: () => void;
  onSave: (finding: string, codes: string[]) => boolean | void;
}

function toCodes(text: string): string[] {
  return text
    .split(/[,\s]+/)
    .map((c) => c.trim().toUpperCase().slice(0, MAX_REVIEW_NAME_CHARS))
    .filter(Boolean)
    .slice(0, MAX_REVIEW_ENTRIES);
}

function NoteFields({ index, text, codes, onText, onCodes }: {
  index: number;
  text: string;
  codes: string;
  onText: (value: string) => void;
  onCodes: (value: string) => void;
}) {
  return (
    <>
      <div className="field-stack">
        <label htmlFor={`recon-text-${index}`} className="t-label">What the lab argued</label>
        <textarea
          id={`recon-text-${index}`}
          className="textarea"
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder="Summarize the evidence the lab described and any gaps..."
          aria-label="What the lab argued"
          maxLength={MAX_OBSERVATION_CHARS}
        />
      </div>
      <div className="field-stack">
        <label htmlFor={`recon-codes-${index}`} className="t-label">Criterion codes (optional, not counted)</label>
        <input
          id={`recon-codes-${index}`}
          className="input t-code"
          type="text"
          value={codes}
          onChange={(e) => onCodes(e.target.value)}
          placeholder="e.g. PVS1, PS4"
          aria-label="Criterion codes (not counted)"
        />
      </div>
    </>
  );
}

export function LabReasoningNote({ index, atObservationLimit, onCancel, onSave }: LabReasoningNoteProps) {
  const [text, setText] = useState('');
  const [codes, setCodes] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const ready = Boolean(text.trim()) && confirmed && !atObservationLimit;

  return (
    <div className="stack-3">
      <p className="t-caption">
        Write down your reading of this lab&apos;s report. The original ClinVar text stays as it is, and your note does
        not count toward today&apos;s class.
      </p>
      <NoteFields index={index} text={text} codes={codes} onText={setText} onCodes={setCodes} />
      <label className="row clickable">
        <input id={`recon-confirm-${index}`} type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span className="t-caption">This is my own note. It does not count toward today&apos;s class.</span>
      </label>
      <div className="row end">
        <button id={`btn-cancel-reconstruction-${index}`} type="button" className="btn quiet sm" onClick={onCancel}>
          Cancel
        </button>
        <button
          id={`btn-save-reconstruction-${index}`}
          type="button"
          className="btn secondary sm"
          disabled={!ready}
          onClick={() => onSave(text.trim().slice(0, MAX_OBSERVATION_CHARS), toCodes(codes))}
        >
          Save note
        </button>
      </div>
    </div>
  );
}
