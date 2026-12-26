import type { ReactNode } from 'react';
import { useSourceUpdates } from '../hooks/useSourceUpdates';
import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../lib/format';
import { readCachedStepContext, type CachedStepContext } from '../lib/prefetch';
import { GENE_HELD_NOTE, heldForGeneLink } from '../lib/steps';
import type { Assessment, AssessmentItem, CaseFile, PictureMode } from '../lib/types';
import { IconCheck, IconCircle } from './Icons';
import { ResultVisuals } from './ResultVisuals';
import { RuleStatusPill } from './RuleStatusPill';

interface ResultPanelProps {
  caseFile?: CaseFile;
  assessment: Assessment;
  pictureMode: PictureMode;
  onOpenResult: () => void;
}

function ClassSummary({ caseFile, assessment }: Pick<ResultPanelProps, 'caseFile' | 'assessment'>) {
  if (assessment.classification) {
    return (
      <>
        <span className={`class-badge ${classKeyFromLabel(assessment.classification) ?? 'vus'}`}>
          {assessment.classification}
        </span>
        <div className="row baseline centre">
          <span className="t-figure score">{formatPoints(assessment.points)}</span>
          <span className="t-caption">points</span>
        </div>
        {caseFile && heldForGeneLink(caseFile, assessment) ? (
          <p className="t-caption strong">{GENE_HELD_NOTE}</p>
        ) : null}
      </>
    );
  }
  if (isAssessmentWithheld(assessment)) {
    return (
      <>
        <p className="t-heading">Class withheld</p>
        <div className="notice warning fill" role="alert">
          {assessment.reasons.map((reason, idx) => (
            <span key={idx}>{reason}</span>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <p className="t-heading muted">No class yet</p>
      <p className="t-caption">Apply a counted criterion in step 4 to score this variant.</p>
    </>
  );
}

function ReadinessItem({ ready, children }: { ready: boolean; children: ReactNode }) {
  return (
    <span className={`readiness-item${ready ? ' ready' : ''}`}>
      {ready ? <IconCheck size={13} data-mark="done" /> : <IconCircle size={13} data-mark="open" />}
      {children}
    </span>
  );
}

function SourceReadiness({ sources }: { sources: CachedStepContext }) {
  const { readyCount, loadingCount, failedCount, totalEligible } = sources;
  if (totalEligible === 0) return null;
  const failed = failedCount > 0 ? ` · ${failedCount} failed` : '';
  return (
    <ReadinessItem ready={readyCount === totalEligible}>
      {loadingCount > 0
        ? `Checking ${loadingCount} source${loadingCount === 1 ? '' : 's'}…${failed}`
        : `${readyCount} of ${totalEligible} public sources checked${failed}`}
    </ReadinessItem>
  );
}

function Readiness({ caseFile }: { caseFile: CaseFile }) {
  const { identity, condition, gene_decision } = caseFile;
  const linked = gene_decision !== 'not_decided' && Boolean(condition?.name);
  return (
    <div className="readiness-list" aria-label="Case readiness">
      <span className="t-label">Readiness</span>
      <ReadinessItem ready={Boolean(identity)}>
        {identity ? `Identity: ${identity.allele_id ?? 'Confirmed'}` : 'Variant not checked yet'}
      </ReadinessItem>
      <ReadinessItem ready={linked}>
        {linked ? `Condition: ${condition?.name}` : 'Condition and gene link not decided'}
      </ReadinessItem>
      <SourceReadiness sources={readCachedStepContext(caseFile)} />
    </div>
  );
}

function CountedChips({ items }: { items: AssessmentItem[] }) {
  return (
    <div className="stack">
      <span className="t-label">Counted · {items.length}</span>
      <div className="counted-chips">
        {items.map((item) => (
          <span key={item.code} className="counted-chip">
            <span className={`code-chip ${item.points < 0 ? 'benign' : 'pathogenic'}`}>{item.code}</span>
            <span className="t-figure">{formatPoints(item.points)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function ResultPanel({ caseFile, assessment, pictureMode, onOpenResult }: ResultPanelProps) {
  useSourceUpdates();
  const countedItems = assessment.items.filter((item) => item.counted);

  return (
    <aside className="cv-panel result-panel" aria-label="Live assessment explanation">
      <div className="result-panel-hero">
        <ResultVisuals assessment={assessment} mode={pictureMode} width={264} />
        <ClassSummary caseFile={caseFile} assessment={assessment} />
        <RuleStatusPill status={assessment.status} />
      </div>

      {assessment.warnings.length > 0 ? (
        <div className="notice warning" role="note">
          {assessment.warnings.map((warning, idx) => (
            <span key={idx} className="t-caption">
              {warning}
            </span>
          ))}
        </div>
      ) : null}

      {caseFile && countedItems.length === 0 ? <Readiness caseFile={caseFile} /> : null}
      {countedItems.length > 0 ? <CountedChips items={countedItems} /> : null}

      <div className="push-bottom">
        <button id="btn-panel-open-result" type="button" className="btn secondary sm fill" onClick={onOpenResult}>
          Open full result
        </button>
      </div>
    </aside>
  );
}
