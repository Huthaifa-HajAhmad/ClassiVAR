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

/** The copy of a case that the curator chose to keep in this browser. */
function useRecoveryCopy(session: ActiveSession | null) {
  const [copy, setCopy] = useState(readCopy);
  const [message, setMessage] = useState('');

  function update(action: 'save' | 'delete') {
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

  return { copy, message, update };
}

function Message({ text }: { text: string }) {
  return text ? <span role="status" className="t-caption">{text}</span> : null;
}

interface BannerProps {
  message: string;
  onRestore: () => void;
  onDelete: () => void;
}

function RecoveryBanner({ message, onRestore, onDelete }: BannerProps) {
  return (
    <div className="notice confirm" role="region" aria-label="Saved browser recovery copy">
      <div className="notice-row">
        <span>
          <strong>Saved recovery copy found.</strong> Restoring opens the copy saved in this browser profile.
        </span>
        <div className="row">
          <button id="restore-copy" type="button" className="btn secondary sm" onClick={onRestore}>
            Restore copy
          </button>
          <button id="delete-copy" type="button" className="btn quiet sm" onClick={onDelete}>
            <IconTrash size={14} />
            Delete copy
          </button>
        </div>
      </div>
      <Message text={message} />
    </div>
  );
}

function HistoryButtons({ undo, redo }: Pick<Props, 'undo' | 'redo'>) {
  return (
    <>
      <button id="case-undo" type="button" className="btn quiet sm" disabled={!undo} onClick={undo} title="Undo last edit">
        <IconUndo size={14} />
        Undo
      </button>
      <button id="case-redo" type="button" className="btn quiet sm" disabled={!redo} onClick={redo} title="Redo edit">
        <IconRedo size={14} />
        Redo
      </button>
    </>
  );
}

function SavingHelp() {
  return (
    <details className="storage-help">
      <summary>About saving</summary>
      <p className="cv-panel t-caption">
        Save downloads a file to your computer. Keep recovery copy keeps a copy of the whole case inside
        this browser, only on this device, until you delete it. Neither happens by itself.
      </p>
    </details>
  );
}

export function CaseTools({ session, undo, redo, restore, variant = 'inline' }: Props) {
  const { copy, message, update } = useRecoveryCopy(session);

  if (variant === 'banner') {
    if (session || !copy) return null;
    return <RecoveryBanner message={message} onRestore={() => restore(copy)} onDelete={() => update('delete')} />;
  }
  if (!session && !copy) return null;

  return (
    <div className="row case-tools" role="group" aria-label="Edit history and recovery">
      <HistoryButtons undo={undo} redo={redo} />
      <button id="keep-copy" type="button" className="btn secondary sm" onClick={() => update('save')}>
        <IconBookmark size={14} />
        {copy ? 'Replace recovery copy' : 'Keep recovery copy'}
      </button>
      {copy ? (
        <button id="delete-copy" type="button" className="btn quiet sm" onClick={() => update('delete')}>
          <IconTrash size={14} />
          Delete copy
        </button>
      ) : null}
      <SavingHelp />
      <Message text={message} />
    </div>
  );
}
