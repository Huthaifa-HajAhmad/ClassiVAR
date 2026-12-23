import { useEffect, useState } from 'react';
import { subscribeLookupCache } from '../lib/api';
import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../lib/format';
import { readCachedStepContext, subscribePrefetchState } from '../lib/prefetch';
import type { Assessment, CaseFile, PictureMode } from '../lib/types';
import { IconCheck } from './Icons';
import { ResultVisuals } from './ResultVisuals';
import { RuleStatusPill } from './RuleStatusPill';

interface ResultPanelProps {
  caseFile?: CaseFile;
  assessment: Assessment;
  pictureMode: PictureMode;
  onOpenResult: () => void;
}

export function ResultPanel({ caseFile, assessment, pictureMode, onOpenResult }: ResultPanelProps) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const u1 = subscribeLookupCache(bump);
    const u2 = subscribePrefetchState(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  const isWithheld = isAssessmentWithheld(assessment);
  const classKey = classKeyFromLabel(assessment.classification);
  const countedItems = assessment.items.filter((item) => item.counted);
  const prefetch = caseFile ? readCachedStepContext(caseFile) : null;

  return (
    <aside className="cv-panel result-panel" aria-label="Live assessment explanation">
      <div className="result-panel-hero">
        <ResultVisuals assessment={assessment} mode={pictureMode} width={264} />

        {assessment.classification ? (
          <>
            <span className={`class-badge ${classKey ?? 'vus'}`}>{assessment.classification}</span>
            <div className="row" style={{ alignItems: 'baseline', justifyContent: 'center', gap: '8px' }}>
              <span className="t-figure" style={{ fontSize: '28px', lineHeight: '32px' }}>
                {formatPoints(assessment.points)}
              </span>
              <span className="t-caption">points</span>
            </div>
          </>
        ) : isWithheld ? (
          <>
            <p className="t-heading">Class withheld</p>
            <div className="notice warning" role="alert" style={{ width: '100%', textAlign: 'left' }}>
              {assessment.reasons.map((reason, idx) => (
                <span key={idx}>{reason}</span>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="t-heading" style={{ color: 'var(--muted-foreground)' }}>
              No class yet
            </p>
            <p className="t-caption">Apply a counted criterion in step 4 to score this variant.</p>
          </>
        )}

        <RuleStatusPill status={assessment.status} />
      </div>

      {assessment.warnings.length > 0 ? (
        <div className="notice warning" role="note">
          {assessment.warnings.map((warning, idx) => (
            <span key={idx} className="t-caption" style={{ color: 'var(--warning-ink)' }}>
              {warning}
            </span>
          ))}
        </div>
      ) : null}

      {caseFile && countedItems.length === 0 ? (
        <div className="readiness-list" aria-label="Case readiness">
          <span className="t-label">Readiness</span>
          <span className={`readiness-item${caseFile.identity ? ' ready' : ''}`}>
            <IconCheck size={13} />
            {caseFile.identity ? `Identity: ${caseFile.identity.allele_id ?? 'Confirmed'}` : 'Identity not verified'}
          </span>
          <span className={`readiness-item${caseFile.gene_decision !== 'not_decided' && caseFile.condition?.name ? ' ready' : ''}`}>
            <IconCheck size={13} />
            {caseFile.gene_decision !== 'not_decided' && caseFile.condition?.name
              ? `Condition: ${caseFile.condition.name}`
              : 'Condition & gene link pending'}
          </span>
          {prefetch && prefetch.totalEligible > 0 ? (
            <span className={`readiness-item${prefetch.readyCount > 0 ? ' ready' : ''}`}>
              <IconCheck size={13} />
              {prefetch.loadingCount > 0
                ? `Prefetching ${prefetch.loadingCount} source${prefetch.loadingCount === 1 ? '' : 's'}…`
                : `${prefetch.readyCount} of ${prefetch.totalEligible} public sources cached${prefetch.failedCount > 0 ? ` · ${prefetch.failedCount} failed` : ''}`}
            </span>
          ) : null}
        </div>
      ) : null}

      {countedItems.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span className="t-label">Counted · {countedItems.length}</span>
          <div className="counted-chips">
            {countedItems.map((item) => {
              const benign = item.points < 0;
              return (
                <span key={item.code} className="counted-chip">
                  <span className={`code-chip ${benign ? 'benign' : 'pathogenic'}`}>
                    {item.code}
                  </span>
                  <span className="t-figure">{formatPoints(item.points)}</span>
                </span>
              );
            })}
          </div>
        </div>
      ) : null}

      <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
        <button
          id="btn-panel-open-result"
          type="button"
          className="btn secondary sm"
          style={{ width: '100%' }}
          onClick={onOpenResult}
        >
          Open full result
        </button>
      </div>
    </aside>
  );
}
