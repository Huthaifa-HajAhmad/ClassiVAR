import type { useCriteriaWorkspaceState } from '../hooks/useCriteriaWorkspaceState';
import type { Assessment, CaseFile, Criterion, PictureMode, StepId } from '../lib/types';
import { ConditionStep } from './steps/ConditionStep';
import { CriteriaStep } from './steps/CriteriaStep';
import { EvidenceStep } from './steps/EvidenceStep';
import { ResultStep } from './steps/ResultStep';
import { VariantStep } from './steps/VariantStep';

export interface WorkspaceStepProps {
  step: StepId;
  caseFile: CaseFile;
  assessment: Assessment;
  criteriaList: Criterion[];
  pictureMode: PictureMode;
  onChangePictureMode: (mode: PictureMode) => void;
  onTryChange: (next: CaseFile) => string | null;
  onSave: () => void;
  onGoTo: (step: StepId) => void;
}

/** The page of the current step. */
export function WorkspaceStep({
  step,
  criteriaList,
  pictureMode,
  criteriaUi,
  onChangePictureMode,
  onTryChange,
  onSave,
  ...shared
}: WorkspaceStepProps & { criteriaUi: ReturnType<typeof useCriteriaWorkspaceState> }) {
  switch (step) {
    case 'variant':
      return <VariantStep {...shared} onChange={onTryChange} />;
    case 'condition':
      return <ConditionStep {...shared} onChange={onTryChange} />;
    case 'evidence':
      return <EvidenceStep {...shared} onChange={onTryChange} />;
    case 'criteria':
      return (
        <CriteriaStep
          {...shared}
          criteriaList={criteriaList}
          uiState={criteriaUi.state}
          uiActions={criteriaUi.actions}
          onTryChange={onTryChange}
        />
      );
    case 'result':
      return (
        <ResultStep
          {...shared}
          list={criteriaList}
          commit={onTryChange}
          pictureMode={pictureMode}
          onChangePictureMode={onChangePictureMode}
          onSave={onSave}
        />
      );
  }
}
