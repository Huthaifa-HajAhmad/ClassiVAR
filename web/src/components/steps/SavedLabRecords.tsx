import { useState } from 'react';
import { addObservation, MAX_OBSERVATIONS, removeRecord } from '../../lib/caseHelpers';
import type { CaseFile, Observation, SavedRecord } from '../../lib/types';
import type { ActionNote } from '../ActionNote';
import { SavedLabRecordCard } from './SavedLabRecordCard';

interface SavedLabRecordsProps {
  caseFile: CaseFile;
  ruleStatus: string;
  onChange: (next: CaseFile) => string | null | void;
}

function noteObservation(rec: SavedRecord, index: number, finding: string, codes: string[]): Observation {
  return {
    source: rec.source?.accession ? `${rec.label} (${rec.source.accession})` : rec.label,
    finding,
    reason: 'Explicit curator reconstruction of an earlier lab report; not counted toward today.',
    origin: 'reconstructed',
    verified: false,
    codes,
    report: index,
  };
}

export function SavedLabRecords({ caseFile, ruleStatus, onChange }: SavedLabRecordsProps) {
  const [noted, setNoted] = useState<{ index: number; note: ActionNote } | null>(null);
  const observations = caseFile.review?.observations ?? [];
  const atObservationLimit = observations.length >= MAX_OBSERVATIONS;

  function saveNote(index: number, finding: string, codes: string[]): boolean {
    const rec = caseFile.records[index];
    if (!rec || atObservationLimit) return false;
    const report = (note: ActionNote) => {
      setNoted({ index, note });
      return note.ok;
    };
    try {
      const rejected = onChange(addObservation(caseFile, noteObservation(rec, index, finding, codes)));
      if (rejected) return report({ ok: false, message: rejected });
      return report({ ok: true, message: `Saved your note on ${rec.label}. Today's criteria were not changed.` });
    } catch (err) {
      return report({ ok: false, message: err instanceof Error ? err.message : 'Unable to save the note.' });
    }
  }

  return (
    <>
      {caseFile.records.map((rec, idx) => (
        <SavedLabRecordCard
          key={`${rec.label}-${rec.source?.accession ?? idx}`}
          record={rec}
          index={idx}
          caseCondition={caseFile.condition}
          ruleStatus={ruleStatus}
          reconstructedNoteCount={
            observations.filter((obs) => obs.report === idx && obs.origin === 'reconstructed').length
          }
          atObservationLimit={atObservationLimit}
          note={noted?.index === idx ? noted.note : null}
          onRemove={(i) => {
            setNoted(null);
            onChange(removeRecord(caseFile, i));
          }}
          onSaveReconstruction={saveNote}
        />
      ))}
    </>
  );
}
