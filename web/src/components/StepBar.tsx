import { IconCheck } from './Icons';
import { isStepDone, STEPS, stepSummary, type CaseStepFacts } from '../lib/steps';
import type { StepId } from '../lib/types';

interface StepBarProps {
  activeStep: StepId;
  facts: CaseStepFacts;
  onSelectStep: (step: StepId) => void;
}

export function StepBar({ activeStep, facts, onSelectStep }: StepBarProps) {
  return (
    <nav className="cv-panel step-bar" aria-label="Case review steps">
      {STEPS.map((step) => {
        const active = step.id === activeStep;
        const done = isStepDone(step.id, facts);
        const summary = stepSummary(step.id, facts);
        return (
          <button
            key={step.id}
            id={`step-nav-${step.id}`}
            type="button"
            className={`step-btn${active ? ' active' : ''}${done ? ' done' : ''}`}
            aria-current={active ? 'step' : undefined}
            aria-label={`Step ${step.number}: ${step.name}${done ? ' (done)' : ''}. ${summary}`}
            onClick={() => onSelectStep(step.id)}
          >
            <span className="step-num" aria-hidden="true">
              {done && !active ? <IconCheck size={13} /> : step.number}
            </span>
            <span className="step-name">{step.name}</span>
            <span className="step-sub">{summary}</span>
          </button>
        );
      })}
    </nav>
  );
}
