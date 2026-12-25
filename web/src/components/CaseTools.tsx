import { useState } from 'react';
import { saveCase } from '../engine';
import type { ActiveSession } from '../hooks/useCaseSession';
import { normalizeCaseForSave } from '../lib/caseHelpers';
import { IconBookmark, IconRedo, IconTrash, IconUndo } from './Icons';

const key = 'classivar-recovery';

interface Props {
  session: ActiveSession | null;
  undo?: () => void;
  redo?: () => void;
  restore: (text: string) => void;
  variant?: 'inline' | 'banner';
}

function readCopy() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function CaseTools({ session, undo, redo, restore, variant = 'inline' }: Props) {
  const [copy, setCopy] = useState(readCopy);
  const [message, setMessage] = useState('');
  if (!session && !copy) return null;

  function updateCopy(action: 'save' | 'delete') {
    try {
      const next = action === 'save' && session
        // The copy names the rules the case was saved with, so restoring it still tells that they differ.
        ? saveCase(normalizeCaseForSave(session.caseFile)) : null;
      if (next) localStorage.setItem(key, next);
      else localStorage.removeItem(key);
      setCopy(next);
      setMessage(next ? 'Recovery copy kept in this browser.' : 'Recovery copy deleted.');
    } catch (error) {
      setMessage(`Could not update recovery copy. ${String(error)}`);
    }
  }

  if (variant === 'banner') {
    if (session || !copy) return null;
    return (
      <div className="notice confirm" role="region" aria-label="Saved browser recovery copy">
        <div className="notice-row">
          <span>
            <strong>Saved recovery copy found.</strong> Restoring opens the copy saved in this browser profile.
          </span>
          <div className="row" style={{ gap: '6px' }}>
            <button id="restore-copy" type="button" className="btn secondary sm" onClick={() => restore(copy)}>
              Restore copy
            </button>
            <button id="delete-copy" type="button" className="btn quiet sm" onClick={() => updateCopy('delete')}>
              <IconTrash size={14} />
              Delete copy
            </button>
          </div>
        </div>
        {message ? <span role="status" className="t-caption">{message}</span> : null}
      </div>
    );
  }

  return (
    <div className="row case-tools" role="group" aria-label="Edit history and recovery">
      <button id="case-undo" type="button" className="btn quiet sm" disabled={!undo} onClick={undo} title="Undo last edit">
        <IconUndo size={14} />
        Undo
      </button>
      <button id="case-redo" type="button" className="btn quiet sm" disabled={!redo} onClick={redo} title="Redo edit">
        <IconRedo size={14} />
        Redo
      </button>
      <button
        id="keep-copy"
        type="button"
        className="btn secondary sm"
        onClick={() => updateCopy('save')}
        title="Saves a manual copy including all case details in this browser until deleted."
      >
        <IconBookmark size={14} />
        {copy ? 'Replace recovery copy' : 'Keep recovery copy'}
      </button>
      {copy ? (
        <button id="delete-copy" type="button" className="btn quiet sm" onClick={() => updateCopy('delete')} title="Delete saved recovery copy from this browser">
          <IconTrash size={14} />
          Delete copy
        </button>
      ) : null}
      {message ? <span role="status" className="t-caption">{message}</span> : null}
    </div>
  );
}
