import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../../lib/format';
import { heldForGeneLink } from '../../lib/steps';
import type { Assessment, ClassKey, GeneDecision, PictureMode, StepId } from '../../lib/types';
import { ResultVisuals } from '../ResultVisuals';
import { RuleStatusPill } from '../RuleStatusPill';

interface ResultHeroProps {
  assessment: Assessment;
  pictureMode: PictureMode;
  geneDecision: GeneDecision;
  onGoTo: (step: StepId) => void;
}

function ClassHeadline({ assessment, classKey, status }: {
  assessment: Assessment;
  classKey: ClassKey | null;
  status: string;
}) {
  const headline = assessment.classification
    ?? (isAssessmentWithheld(assessment) ? 'Class withheld' : 'No class yet');
  return (
    <>
      <h2 id="result-class-title" className={assessment.classification ? 't-display result-class' : 't-display result-class muted'}>
        {classKey ? <span className={`class-dot ${classKey}`} aria-hidden="true" /> : null}
        {headline}
      </h2>
      <div className="row baseline">
        {assessment.classification ? (
          <>
            <span className="t-figure score">{formatPoints(assessment.points)}</span>
            <span className="t-body muted">points</span>
          </>
        ) : null}
        <RuleStatusPill status={status} />
      </div>
    </>
  );
}

function HeroNotices({ assessment, heldAtVus, onGoTo }: {
  assessment: Assessment;
  heldAtVus: boolean;
  onGoTo: (step: StepId) => void;
}) {
  const isWithheld = isAssessmentWithheld(assessment);
  return (
    <>
      {heldAtVus ? (
        <div className="notice warning" role="note">
          <span>Held at VUS because the gene–condition link is marked doubtful. The points are unchanged.</span>
        </div>
      ) : null}

      {isWithheld ? (
        <div className="notice warning" role="alert">
          <strong>Why the class is withheld</strong>
          {assessment.reasons.map((reason, idx) => (
            <span key={idx}>{reason}</span>
          ))}
        </div>
      ) : null}

      {!assessment.classification && !isWithheld ? (
        <div className="cv-sunken">
          <p className="t-body">
            Apply at least one counted criterion in{' '}
            <button id="btn-jump-criteria" type="button" className="btn quiet sm" onClick={() => onGoTo('criteria')}>
              Step 4 · Criteria
            </button>{' '}
            to compute a classification.
          </p>
        </div>
      ) : null}
    </>
  );
}

/** The class in the largest type, with its points and review status, beside the picture of the class. */
export function ResultHero({ assessment, pictureMode, geneDecision, onGoTo }: ResultHeroProps) {
  const classKey = classKeyFromLabel(assessment.classification);
  return (
    <section className="result-hero" aria-labelledby="result-class-title">
      <div className="result-hero-picture">
        <ResultVisuals assessment={assessment} mode={pictureMode} width={340} />
      </div>

      <div className="stack result-hero-side">
        <ClassHeadline assessment={assessment} classKey={classKey} status={assessment.status} />
        <HeroNotices
          assessment={assessment}
          heldAtVus={heldForGeneLink({ gene_decision: geneDecision }, assessment)}
          onGoTo={onGoTo}
        />
      </div>
    </section>
  );
}
