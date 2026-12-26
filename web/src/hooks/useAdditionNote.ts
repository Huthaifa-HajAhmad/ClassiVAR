import { useEffect, useRef, useState } from 'react';

/** The note about an entry just added. It ends when an entry goes away, by Remove or by Undo. */
export function useAdditionNote<Note>(entryCount: number) {
  const [note, setNote] = useState<Note | null>(null);
  const lastCount = useRef(entryCount);
  useEffect(() => {
    if (entryCount < lastCount.current) setNote(null);
    lastCount.current = entryCount;
  }, [entryCount]);
  return [note, setNote] as const;
}
