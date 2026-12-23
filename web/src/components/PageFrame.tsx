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
  const isWithheld = isAssessmentWithheld(assessment);
  const classKey = classKeyFromLabel(assessment.classification);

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

      {step !== 'result' ? (
        <div className="result-strip" aria-label="Current assessment summary">
          {assessment.classification ? (
            <>
              <span className={`class-badge ${classKey ?? 'vus'}`}>{assessment.classification}</span>
              <span className="t-figure">{formatPoints(assessment.points)} pts</span>
            </>
          ) : isWithheld ? (
            <span className="notice warning" style={{ padding: '4px 10px' }}>
              <strong>Class withheld</strong>
            </span>
          ) : (
            <span className="t-body" style={{ color: 'var(--muted-foreground)', fontWeight: 600 }}>
              No class yet
            </span>
          )}
          <span className="grow" />
          <RuleStatusPill status={assessment.status} />
          <button
            id="btn-strip-open-result"
            type="button"
            className="btn quiet sm"
            onClick={() => onGoTo('result')}
          >
            Open result
          </button>
        </div>
      ) : null}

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
