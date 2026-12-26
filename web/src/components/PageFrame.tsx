import type { ReactNode } from 'react';
import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../lib/format';
import { previousStep, stepById, stepKicker } from '../lib/steps';
import type { Assessment, StepId } from '../lib/types';
import { IconChevronLeft } from './Icons';
import { RuleStatusPill } from './RuleStatusPill';

interface PageFrameProps {
  step: StepId;
  title?: string;
  tools?: ReactNode;
  assessment: Assessment;
  onGoTo: (step: StepId) => void;
  footerRight?: ReactNode;
  children: ReactNode;
}

function PrintedClass({ assessment }: { assessment: Assessment }) {
  if (assessment.classification) {
    return (
      <>
        <span className={`class-badge ${classKeyFromLabel(assessment.classification) ?? 'vus'}`}>
          {assessment.classification}
        </span>
        <span><span className="t-figure">{formatPoints(assessment.points)}</span> pts</span>
      </>
    );
  }
  return isAssessmentWithheld(assessment) ? (
    <span className="notice warning context-withheld">
      <strong>Class withheld</strong>
    </span>
  ) : (
    <span className="t-body muted strong">No class yet</span>
  );
}

/** Printed only: on screen the bar above the page shows the class. */
function PrintedSummary({ assessment }: { assessment: Assessment }) {
  return (
    <div className="result-strip" aria-label="Current assessment summary">
      <PrintedClass assessment={assessment} />
      <span className="grow" />
      <RuleStatusPill status={assessment.status} />
    </div>
  );
}

export function PageFrame({
  step,
  title,
  tools,
  assessment,
  onGoTo,
  footerRight,
  children,
}: PageFrameProps) {
  const def = stepById(step);
  const prev = previousStep(step);

  return (
    <section className="cv-panel page-frame" aria-labelledby={`page-title-${step}`}>
      <div className="page-head">
        <div className="page-head-text">
          <span className="t-label">{stepKicker(step)}</span>
          <h1 id={`page-title-${step}`} className="t-title">
            {title ?? def.question}
          </h1>
        </div>
        {tools ? <div className="row">{tools}</div> : null}
      </div>

      {step !== 'result' ? <PrintedSummary assessment={assessment} /> : null}

      <div className="page-body">{children}</div>

      <footer className="page-foot">
        {prev ? (
          <button
            id={`btn-back-${prev.id}`}
            type="button"
            className="btn quiet"
            onClick={() => onGoTo(prev.id)}
          >
            <IconChevronLeft size={15} />
            {prev.name}
          </button>
        ) : null}
        <span className="grow" />
        {footerRight}
      </footer>
    </section>
  );
}
