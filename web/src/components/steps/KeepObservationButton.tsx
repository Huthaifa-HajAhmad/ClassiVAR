import { useState } from 'react';
import { formatLookupObservationFinding, isObservationAlreadyKept } from '../../lib/caseHelpers';
import type { CaseFile, LookupItem } from '../../lib/types';
import { ActionNoteLine, type ActionNote } from '../ActionNote';
import { IconCheck } from '../Icons';

interface KeepObservationButtonProps {
  id: string;
  caseFile: CaseFile;
  item: LookupItem;
  source: string;
  fetchedOn: string;
  onKeepLookup: (item: LookupItem, source: string, fetchedOn: string) => ActionNote | void;
}

export function KeepObservationButton({ id, caseFile, item, source, fetchedOn, onKeepLookup }: KeepObservationButtonProps) {
  const [note, setNote] = useState<ActionNote | null>(null);
  const kept = isObservationAlreadyKept(caseFile, formatLookupObservationFinding(item.title, item.detail, source));

  return (
    <div className="stack-1">
      <div className="row end">
        <button
          id={id}
          type="button"
          className="btn secondary sm"
          aria-disabled={kept}
          onClick={() => kept ? undefined : setNote(onKeepLookup(item, source, fetchedOn) ?? null)}
        >
          {kept ? <>Kept<IconCheck size={13} /></> : 'Keep as observation'}
        </button>
      </div>
      <ActionNoteLine note={note && (!note.ok || kept) ? note : null} />
    </div>
  );
}
