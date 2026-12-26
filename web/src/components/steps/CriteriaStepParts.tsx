import { formatProgressWords } from '../../lib/criteria';
import type { GuidedEntry } from '../../lib/guidedGroups';
import type { CriteriaViewMode } from '../../lib/types';
import type { ReviewPlan } from '../../reviewEngine';
import { IconChevronRight } from '../Icons';

interface CriteriaViewSwitchProps {
  viewMode: CriteriaViewMode;
  onChange: (mode: CriteriaViewMode) => void;
}

export function CriteriaViewSwitch({ viewMode, onChange }: CriteriaViewSwitchProps) {
  return (
    <div className="seg" role="group" aria-label="Criteria view mode">
      <button id="btn-criteria-suggested" type="button" aria-pressed={viewMode === 'suggested'} onClick={() => onChange('suggested')}>Suggested</button>
      <button id="btn-criteria-guided" type="button" aria-pressed={viewMode === 'guided'} onClick={() => onChange('guided')}>Guided</button>
      <button id="btn-criteria-all" type="button" aria-pressed={viewMode === 'all'} onClick={() => onChange('all')}>All criteria</button>
    </div>
  );
}

interface CriteriaStepFooterProps {
  /** The group after this one; undefined when the result comes next. */
  next?: GuidedEntry;
  position: string;
  onNextGroup: () => void;
  onResult: () => void;
}

export function CriteriaStepFooter({ next, position, onNextGroup, onResult }: CriteriaStepFooterProps) {
  return next ? (
    <>
      <span className="t-caption">{position}</span>
      <button id="btn-next-group" type="button" className="btn primary" onClick={onNextGroup}>
        Next · {next.group.label}
        <IconChevronRight size={15} />
      </button>
    </>
  ) : (
    <button id="btn-next-result" type="button" className="btn primary" onClick={onResult}>
      Continue to Result
      <IconChevronRight size={15} />
    </button>
  );
}

interface ReviewProgressProps {
  plan: ReviewPlan;
  countedTotal: number;
  referenceCount: number;
  /** The open group, to offer a jump to the suggested one; null when no group is open. */
  suggestAfter: number | null;
  onSelectGroup: (index: number) => void;
}

/** How far the review is, and evidence that the loaded rules cannot count. */
export function ReviewProgress({
  plan,
  countedTotal,
  referenceCount,
  suggestAfter,
  onSelectGroup,
}: ReviewProgressProps) {
  const suggestion = suggestAfter !== null && plan.nextStep?.index !== suggestAfter ? plan.nextStep : null;
  return (
    <>
      <div className="row between">
        <span className="t-caption">
          Review progress: {formatProgressWords(plan.totalProgress, referenceCount)} ({countedTotal} counted —
          not confidence in a class)
        </span>
        {suggestion ? (
          <button id="btn-guided-next-suggested" type="button" className="btn quiet sm" onClick={() => onSelectGroup(suggestion.index)}>
            Next suggested: {suggestion.name}
          </button>
        ) : null}
      </div>
      {plan.ruleMismatch && plan.ruleMismatchMessage ? (
        <div className="notice warning" role="alert">
          {plan.ruleMismatchMessage}
        </div>
      ) : null}
      {plan.setAside.length > 0 ? (
        <div className="notice" role="note">
          Set aside from other rules (preserved, not counted): {plan.setAside.join(', ')}.
        </div>
      ) : null}
    </>
  );
}

export function CriteriaFilter({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="criteria-search" className="t-label">
        Filter criteria
      </label>
      <input
        id="criteria-search"
        className="input"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search by code (e.g. PVS1) or description…"
        aria-label="Filter criteria by code or description"
      />
    </div>
  );
}

export function SignLegend() {
  return (
    <p className="t-caption">
      + marks evidence towards pathogenic, − marks evidence towards benign.
    </p>
  );
}
