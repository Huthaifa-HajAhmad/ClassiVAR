import { useEffect, useState, type CSSProperties } from 'react';
import type { Assessment, CaseFile, CriteriaViewMode, Criterion, PictureMode, StepId } from '../lib/types';
import {
  readStoredInterpCollapsed,
  readStoredInterpWidth,
  writeStoredInterpCollapsed,
  writeStoredInterpWidth,
} from '../lib/workspaceLayout';
import { useCriteriaWorkspaceState } from '../hooks/useCriteriaWorkspaceState';
import { InterpretationPane } from './InterpretationPane';
import { WorkspaceContextBar } from './WorkspaceContextBar';
import { ConditionStep } from './steps/ConditionStep';
import { CriteriaStep } from './steps/CriteriaStep';
import { EvidenceStep } from './steps/EvidenceStep';
import { ResultStep } from './steps/ResultStep';
import { VariantStep } from './steps/VariantStep';

interface WorkspaceBodyProps {
  step: StepId;
  caseFile: CaseFile;
  assessment: Assessment;
  criteriaList: Criterion[];
  pictureMode: PictureMode;
  criteriaView?: CriteriaViewMode;
  onChangeCriteriaView?: (mode: CriteriaViewMode) => void;
  onChangePictureMode: (mode: PictureMode) => void;
  onTryChange: (next: CaseFile) => string | null;
  onSave: () => void;
  onGoTo: (step: StepId) => void;
}

export function WorkspaceBody({
  step,
  caseFile,
  assessment,
  criteriaList,
  pictureMode,
  criteriaView,
  onChangeCriteriaView,
  onChangePictureMode,
  onTryChange,
  onSave,
  onGoTo,
}: WorkspaceBodyProps) {
  const [interpWidth, setInterpWidth] = useState<number>(readStoredInterpWidth);
  const [interpCollapsed, setInterpCollapsed] = useState<boolean>(readStoredInterpCollapsed);
  const criteriaUi = useCriteriaWorkspaceState({
    viewMode: criteriaView,
    onChangeViewMode: onChangeCriteriaView,
  });

  useEffect(() => writeStoredInterpWidth(interpWidth), [interpWidth]);
  useEffect(() => writeStoredInterpCollapsed(interpCollapsed), [interpCollapsed]);

  const onChange = onTryChange;

  const hasInterpretation = step !== 'result';
  const workspaceStyle = {
    '--interp-width': `${interpWidth}px`,
  } as CSSProperties;

  return (
    <main id="main-content" className="workspace-shell">
      <WorkspaceContextBar
        step={step}
        caseFile={caseFile}
        assessment={assessment}
        collapsed={interpCollapsed}
        onToggleCollapsed={() => setInterpCollapsed((prev) => !prev)}
      />

      <div
        className={`workspace${hasInterpretation && interpCollapsed ? ' is-collapsed' : ''}${
          hasInterpretation ? '' : ' is-single-column'
        }`}
        style={workspaceStyle}
      >
        <div className="workspace-main">
          {step === 'variant' ? (
            <VariantStep
              caseFile={caseFile}
              assessment={assessment}
              onChange={onChange}
              onGoTo={onGoTo}
            />
          ) : null}

          {step === 'condition' ? (
            <ConditionStep
              caseFile={caseFile}
              assessment={assessment}
              onChange={onChange}
              onGoTo={onGoTo}
            />
          ) : null}

          {step === 'evidence' ? (
            <EvidenceStep
              caseFile={caseFile}
              assessment={assessment}
              onChange={onChange}
              onGoTo={onGoTo}
            />
          ) : null}

          {step === 'criteria' ? (
            <CriteriaStep
              caseFile={caseFile}
              criteriaList={criteriaList}
              assessment={assessment}
              uiState={criteriaUi.state}
              uiActions={criteriaUi.actions}
              onTryChange={onTryChange}
              onGoTo={onGoTo}
            />
          ) : null}

          {step === 'result' ? (
            <ResultStep list={criteriaList} commit={onTryChange}
              caseFile={caseFile}
              assessment={assessment}
              pictureMode={pictureMode}
              onChangePictureMode={onChangePictureMode}
              onSave={onSave}
              onGoTo={onGoTo}
            />
          ) : null}
        </div>

        {hasInterpretation ? (
          <InterpretationPane
            caseFile={caseFile}
            assessment={assessment}
            pictureMode={pictureMode}
            width={interpWidth}
            collapsed={interpCollapsed}
            onWidthChange={setInterpWidth}
            onCollapsedChange={setInterpCollapsed}
            onOpenResult={() => onGoTo('result')}
          />
        ) : null}
      </div>
    </main>
  );
}
