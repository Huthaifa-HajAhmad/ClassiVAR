import { useRef, useState, type PointerEvent } from 'react';
import { clampInterpWidth } from '../lib/workspaceLayout';

/** Dragging the left edge of the interpretation panel: moving to the left makes the panel wider. */
export function useEdgeDrag(width: number, onWidthChange: (next: number) => void) {
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; width: number } | null>(null);

  function begin(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, width };
    setDragging(true);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!start.current) return;
    onWidthChange(clampInterpWidth(start.current.width + start.current.x - event.clientX));
  }

  function end() {
    start.current = null;
    setDragging(false);
  }

  return {
    dragging,
    handlers: { onPointerDown: begin, onPointerMove: move, onPointerUp: end, onPointerCancel: end },
  };
}
