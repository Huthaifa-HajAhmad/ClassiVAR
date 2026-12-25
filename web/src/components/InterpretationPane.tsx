import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatPoints, isAssessmentWithheld } from '../lib/format';
import type { Assessment, CaseFile, PictureMode } from '../lib/types';
import {
  clampInterpWidth,
  DEFAULT_INTERP_WIDTH,
  INTERP_RESIZE_STEP,
  MAX_INTERP_WIDTH,
  MIN_INTERP_WIDTH,
} from '../lib/workspaceLayout';
import { IconPanelRightClose, IconPanelRightOpen } from './Icons';
import { ResultPanel } from './ResultPanel';

interface InterpretationPaneProps {
  caseFile: CaseFile;
  assessment: Assessment;
  pictureMode: PictureMode;
  width: number;
  collapsed: boolean;
  onWidthChange: (next: number) => void;
  onCollapsedChange: (next: boolean) => void;
  onOpenResult: () => void;
}

function dockScoreLabel(assessment: Assessment): string {
  if (assessment.classification) return formatPoints(assessment.points);
  if (isAssessmentWithheld(assessment)) return '!';
  return '0';
}

export function InterpretationPane({
  caseFile,
  assessment,
  pictureMode,
  width,
  collapsed,
  onWidthChange,
  onCollapsedChange,
  onOpenResult,
}: InterpretationPaneProps) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startX: event.clientX, startWidth: width };
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return;
    const delta = dragRef.current.startX - event.clientX;
    onWidthChange(clampInterpWidth(dragRef.current.startWidth + delta));
  }

  function handlePointerUp() {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onWidthChange(clampInterpWidth(width + INTERP_RESIZE_STEP));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onWidthChange(clampInterpWidth(width - INTERP_RESIZE_STEP));
    } else if (event.key === 'Home') {
      event.preventDefault();
      onWidthChange(MIN_INTERP_WIDTH);
    } else if (event.key === 'End') {
      event.preventDefault();
      onWidthChange(MAX_INTERP_WIDTH);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onWidthChange(DEFAULT_INTERP_WIDTH);
    }
  }

  return (
    <>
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onWidthChange(DEFAULT_INTERP_WIDTH)}
        onKeyDown={handleKeyDown}
      />

      <div id="interpretation-pane" className="cv-panel interpretation-pane">
        <div className="interp-head">
          <span className="t-label">Live interpretation</span>
          <button
            id="btn-collapse-interp"
            type="button"
            className="btn quiet sm"
            aria-expanded={!collapsed}
            aria-controls="interpretation-pane"
            aria-label="Collapse interpretation panel"
            onClick={() => onCollapsedChange(true)}
            title="Collapse panel"
          >
            <IconPanelRightClose size={15} />
          </button>
        </div>

        <ResultPanel
          caseFile={caseFile}
          assessment={assessment}
          pictureMode={pictureMode}
          onOpenResult={onOpenResult}
        />
      </div>

      <div className="interp-dock" id="interp-dock">
        <button
          id="btn-expand-interp"
          type="button"
          className="interp-dock-btn"
          aria-expanded={!collapsed}
          aria-controls="interpretation-pane"
          aria-label="Expand interpretation panel"
          onClick={() => onCollapsedChange(false)}
        >
          <IconPanelRightOpen size={14} />
          <span>Interpretation</span>
          <span className="t-figure">{dockScoreLabel(assessment)}</span>
        </button>
      </div>
    </>
  );
}
