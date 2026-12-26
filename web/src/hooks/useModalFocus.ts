import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Tab on the last control goes to the first one, and Shift+Tab on the first one goes to the last. */
function keepTabInside(event: KeyboardEvent, area: HTMLElement) {
  const controls = area.querySelectorAll<HTMLElement>(FOCUSABLE);
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (!first || !last) return;
  const [edge, target] = event.shiftKey ? [first, last] : [last, first];
  if (document.activeElement !== edge) return;
  event.preventDefault();
  target.focus();
}

/**
 * Keyboard use of a dialog: it opens with the focus on `firstRef`, Tab stays inside `dialogRef`,
 * Escape cancels, and closing puts the focus back where it was.
 */
export function useModalFocus(open: boolean, onCancel: () => void): {
  dialogRef: RefObject<HTMLDivElement | null>;
  firstRef: RefObject<HTMLButtonElement | null>;
} {
  const firstRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      const prev = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (prev && prev.isConnected) prev.focus();
      return;
    }
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    firstRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Tab' && dialogRef.current) {
        keepTabInside(e, dialogRef.current);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  return { dialogRef, firstRef };
}
