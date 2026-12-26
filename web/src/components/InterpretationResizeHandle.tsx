import type { KeyboardEvent } from 'react';
import { useEdgeDrag } from '../hooks/useEdgeDrag';
import { DEFAULT_INTERP_WIDTH, interpWidthForKey, MAX_INTERP_WIDTH, MIN_INTERP_WIDTH } from '../lib/workspaceLayout';

interface InterpretationResizeHandleProps {
  width: number;
  onWidthChange: (next: number) => void;
}

/** The edge between the page and the interpretation panel, for the pointer and the keyboard. */
export function InterpretationResizeHandle({ width, onWidthChange }: InterpretationResizeHandleProps) {
  const { dragging, handlers } = useEdgeDrag(width, onWidthChange);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const next = interpWidthForKey(event.key, width);
    if (next === null) return;
    event.preventDefault();
    onWidthChange(next);
  }

  return (
    <button
      type="button"
      id="interp-resize-handle"
      className={`interp-handle${dragging ? ' is-dragging' : ''}`}
      // ARIA (the accessibility standard) allows a separator that can receive the focus: it works like a slider.
      // eslint-disable-next-line jsx-a11y-x/no-interactive-element-to-noninteractive-role
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize interpretation panel"
      aria-controls="interpretation-pane"
      aria-valuemin={MIN_INTERP_WIDTH}
      aria-valuemax={MAX_INTERP_WIDTH}
      aria-valuenow={width}
      title="Drag or use Left and Right arrows to resize. Double-click or press Enter to reset."
      {...handlers}
      onDoubleClick={() => onWidthChange(DEFAULT_INTERP_WIDTH)}
      onKeyDown={handleKeyDown}
    />
  );
}
