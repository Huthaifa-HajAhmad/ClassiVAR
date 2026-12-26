import { useEffect, useRef, useState } from 'react';

/**
 * A menu behind a button. Escape closes it and puts the focus back on the button.
 * A press outside `areaRef`, the element that holds the button and the menu, closes it too.
 */
export function useMenu() {
  const [open, setOpen] = useState(false);
  const areaRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPress = (event: PointerEvent) => {
      if (!areaRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPress);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPress);
    };
  }, [open]);

  return { open, areaRef, buttonRef, toggle: () => setOpen((value) => !value), close: () => setOpen(false) };
}
