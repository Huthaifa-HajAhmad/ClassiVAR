import { useRef, type RefObject } from 'react';
import type { ActiveSession } from '../lib/caseSession';
import { typedField, TYPING_PAUSE_MS } from '../lib/typedField';
import type { CaseFile } from '../lib/types';

const MAX_UNDO_STEPS = 100;

type Steps = RefObject<ActiveSession[]>;

/** Tells whether an edit continues the text being typed. */
function useTypingRun() {
  /** The text box being typed in, and when its last keystroke came. */
  const typing = useRef<{ field: string; at: number } | null>(null);

  /** Is this edit the next keystroke in the same text box? Then undo keeps one step for the run. */
  function continues(before: CaseFile, after: CaseFile): boolean {
    const field = typedField(before, after);
    const last = typing.current;
    const now = Date.now();
    typing.current = field ? { field, at: now } : null;
    return field !== null && last?.field === field && now - last.at < TYPING_PAUSE_MS;
  }

  function end() {
    typing.current = null;
  }

  return { continues, end };
}

/** The versions of the case before and after the one on the screen. */
export function useUndoSteps() {
  const past = useRef<ActiveSession[]>([]);
  const future = useRef<ActiveSession[]>([]);
  const typing = useTypingRun();

  function clear() {
    past.current = [];
    future.current = [];
    typing.end();
  }

  function record(before: ActiveSession, after: CaseFile) {
    if (!typing.continues(before.caseFile, after)) {
      past.current = [...past.current.slice(1 - MAX_UNDO_STEPS), before];
    }
    future.current = [];
  }

  /** Takes the nearest version from one side and keeps the current one on the other side. */
  function move(from: Steps, to: Steps, current: ActiveSession): ActiveSession | undefined {
    const target = from.current.pop();
    if (!target) return undefined;
    to.current.push(current);
    typing.end();
    return target;
  }

  return {
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    clear,
    record,
    endTyping: typing.end,
    back: (current: ActiveSession) => move(past, future, current),
    forward: (current: ActiveSession) => move(future, past, current),
  };
}
