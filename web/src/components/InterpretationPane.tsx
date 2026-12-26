import { formatPoints, isAssessmentWithheld } from '../lib/format';
import type { Assessment, CaseFile, PictureMode } from '../lib/types';
import { IconPanelRightOpen } from './Icons';
import { InterpretationResizeHandle } from './InterpretationResizeHandle';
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

/** What is left of the panel when it is folded. */
function InterpretationDock({
  assessment,
  collapsed,
  onExpand,
}: Pick<InterpretationPaneProps, 'assessment' | 'collapsed'> & { onExpand: () => void }) {
  return (
    <div className="interp-dock" id="interp-dock">
      <button
        id="btn-expand-interp"
        type="button"
        className="interp-dock-btn"
        aria-expanded={!collapsed}
        aria-controls="interpretation-pane"
        aria-label="Expand interpretation panel"
        onClick={onExpand}
      >
        <IconPanelRightOpen size={14} />
        <span>Interpretation</span>
        <span className="t-figure">{dockScoreLabel(assessment)}</span>
      </button>
    </div>
  );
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
  return (
    <>
      <InterpretationResizeHandle width={width} onWidthChange={onWidthChange} />

      <div id="interpretation-pane" className="cv-panel interpretation-pane">
        <div className="interp-head">
          <span className="t-label">Live interpretation</span>
        </div>

        <ResultPanel
          caseFile={caseFile}
          assessment={assessment}
          pictureMode={pictureMode}
          onOpenResult={onOpenResult}
        />
      </div>

      <InterpretationDock assessment={assessment} collapsed={collapsed} onExpand={() => onCollapsedChange(false)} />
    </>
  );
}
