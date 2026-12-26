import { useEffect, useRef, useState } from 'react';
import { isMondoId } from '../lib/caseHelpers';

/** The id as the case stores it, or an empty text while it is not complete. */
export function completeMondoId(text: string): string {
  return isMondoId(text) ? text.trim().toUpperCase() : '';
}

/** The MONDO box. It holds an unfinished id, which the case does not store. */
export function useMondoDraft(savedId: string) {
  const [text, setText] = useState(savedId);
  /** The id this page itself put in the case. Any other change came from outside and replaces the text. */
  const ownId = useRef(savedId);

  useEffect(() => {
    if (savedId === ownId.current) return;
    ownId.current = savedId;
    setText(savedId);
  }, [savedId]);

  return {
    text,
    isInvalid: text.trim().length > 0 && !isMondoId(text),
    /** Shows a text whose id is about to be saved in the case. */
    show: (nextText: string, nextSavedId: string) => {
      setText(nextText);
      ownId.current = nextSavedId;
    },
  };
}
