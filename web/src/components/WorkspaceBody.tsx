import type { CSSProperties } from 'react';
import { useCriteriaWorkspaceState } from '../hooks/useCriteriaWorkspaceState';
import { useInterpretationLayout } from '../hooks/useInterpretationLayout';
import type { CriteriaViewMode } from '../lib/types';
import { InterpretationPane } from './InterpretationPane';
import { WorkspaceContextBar } from './WorkspaceContextBar';
import { WorkspaceStep, type WorkspaceStepProps } from './WorkspaceStep';

interface WorkspaceBodyProps extends WorkspaceStepProps {
  criteriaView?: CriteriaViewMode;
  onChangeCriteriaView?: (mode: CriteriaViewMode) => void;
}

function workspaceClass(hasInterpretation: boolean, collapsed: boolean): string {
  if (!hasInterpretation) return 'workspace is-single-column';
  return collapsed ? 'workspace is-collapsed' : 'workspace';
}

export function WorkspaceBody({ criteriaView, onChangeCriteriaView, ...stepProps }: WorkspaceBodyProps) {
  const { step, caseFile, assessment, pictureMode, onGoTo } = stepProps;
  const { width, setWidth, collapsed, setCollapsed } = useInterpretationLayout();
  // Kept here, not in the criteria page, so it survives a visit to another step.
  const criteriaUi = useCriteriaWorkspaceState({
    viewMode: criteriaView,
    onChangeViewMode: onChangeCriteriaView,
  });
  const hasInterpretation = step !== 'result';

  return (
    <main id="main-content" className="workspace-shell">
      <WorkspaceContextBar
        step={step}
        caseFile={caseFile}
        assessment={assessment}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((prev) => !prev)}
      />

      <div
        className={workspaceClass(hasInterpretation, collapsed)}
        style={{ '--interp-width': `${width}px` } as CSSProperties}
      >
        <div className="workspace-main">
          <WorkspaceStep {...stepProps} criteriaUi={criteriaUi} />
        </div>

        {hasInterpretation ? (
          <InterpretationPane
            caseFile={caseFile}
            assessment={assessment}
            pictureMode={pictureMode}
            width={width}
            collapsed={collapsed}
            onWidthChange={setWidth}
            onCollapsedChange={setCollapsed}
            onOpenResult={() => onGoTo('result')}
          />
        ) : null}
      </div>
    </main>
  );
}
