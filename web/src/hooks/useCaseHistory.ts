import { useEffect, useRef, useState } from 'react';
import type { ActiveSession } from '../lib/caseSession';
import { useUndoSteps } from './useUndoSteps';

/** The browser asks before closing a tab that holds unsaved edits. */
function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
}

/** The open case with its undo and redo steps, and whether it holds unsaved edits. */
export function useCaseHistory({ onTravel }: { onTravel: () => void }) {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [generation, setGeneration] = useState(0);
  const [dirty, setDirty] = useState(false);
  const saved = useRef<ActiveSession | null>(null);
  const steps = useUndoSteps();
  useUnsavedWarning(dirty);

  function show(next: ActiveSession | null, unsaved: boolean) {
    setSession(next);
    setDirty(unsaved);
  }

  function replaceCase(next: ActiveSession | null, unsaved: boolean) {
    steps.clear();
    saved.current = unsaved ? null : next;
    show(next, unsaved);
    setGeneration((value) => value + 1);
  }

  /** `newRules`: the edit loaded other rules. Earlier steps were scored with the old ones, so they cannot come back. */
  function recordEdit(next: ActiveSession, newRules: boolean) {
    if (newRules || !session) steps.clear();
    else steps.record(session, next.caseFile);
    show(next, true);
  }

  function markSaved(next: ActiveSession) {
    steps.endTyping();
    saved.current = next;
    show(next, false);
  }

  function travel(take: typeof steps.back) {
    const target = session && take(session);
    if (!target) return;
    show(target, target !== saved.current);
    setGeneration((value) => value + 1);
    onTravel();
  }

  return {
    session, generation, dirty,
    replaceCase, recordEdit, markSaved,
    dropCase: () => setSession(null),
    undo: steps.canUndo ? () => travel(steps.back) : undefined,
    redo: steps.canRedo ? () => travel(steps.forward) : undefined,
  };
}
