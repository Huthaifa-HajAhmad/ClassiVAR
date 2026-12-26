import { useConditionEntry } from '../../hooks/useConditionEntry';
import type { Assessment, CaseFile, StepId } from '../../lib/types';
import { IconChevronRight } from '../Icons';
import { PageFrame } from '../PageFrame';
import { ConditionFieldsSection } from './ConditionFieldsSection';
import { GeneLinkSection } from './GeneLinkSection';
import { RecentInputsControl } from './RecentInputsControl';

interface ConditionStepProps {
  caseFile: CaseFile;
  assessment: Assessment;
  onChange: (next: CaseFile) => void;
  onGoTo: (step: StepId) => void;
}

export function ConditionStep({ caseFile, assessment, onChange, onGoTo }: ConditionStepProps) {
  const entry = useConditionEntry(caseFile, onChange);
  const { enabled, recents, toggle, clear } = entry.recent;

  return (
    <PageFrame
      step="condition"
      assessment={assessment}
      onGoTo={onGoTo}
      footerRight={
        <button id="btn-next-evidence" type="button" className="btn primary" onClick={() => onGoTo('evidence')}>
          Continue to Evidence
          <IconChevronRight size={15} />
        </button>
      }
    >
      <div className="section">
        <ConditionFieldsSection entry={entry} />
      </div>
      <GeneLinkSection entry={entry} />
      <RecentInputsControl
        idPrefix="conditions"
        enabled={enabled}
        hasItems={recents.genes.length > 0 || recents.conditions.length > 0}
        onToggle={toggle}
        onClear={clear}
      />
    </PageFrame>
  );
}
