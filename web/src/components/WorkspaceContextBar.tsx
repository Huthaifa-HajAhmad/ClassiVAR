import { useEffect, useState } from 'react';
import { subscribeLookupCache } from '../lib/api';
import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../lib/format';
import { readCachedStepContext, subscribePrefetchState } from '../lib/prefetch';
import type { Assessment, CaseFile, StepId } from '../lib/types';
import { summarizeCaseContext } from '../lib/workspaceLayout';
import { IconPanelRightClose, IconPanelRightOpen } from './Icons';
import { RuleStatusPill } from './RuleStatusPill';

interface WorkspaceContextBarProps {
  step: StepId;
  caseFile: CaseFile;
  assessment: Assessment;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function WorkspaceContextBar({
  step,
  caseFile,
  assessment,
  collapsed,
  onToggleCollapsed,
}: WorkspaceContextBarProps) {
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

  const ctx = summarizeCaseContext(caseFile);
  const prefetch = readCachedStepContext(caseFile);
  const classKey = classKeyFromLabel(assessment.classification);
  const isWithheld = isAssessmentWithheld(assessment);
  const showToggle = step !== 'result';
  // Keep RuleStatusPill and score inline only when the side ResultPanel is collapsed on Steps 1-4.
  const showInlineSummary = collapsed && step !== 'result';

  return (
    <div className="context-bar" role="region" aria-label="Case context">
      <div className="context-identity">
        {ctx.alleleId ? <span className="code-chip neutral">{ctx.alleleId}</span> : null}
        <span className="t-code context-primary" title={ctx.primaryLabel}>
          {ctx.primaryLabel}
        </span>
        {ctx.secondaryLabel ? (
          <span className="t-code context-secondary" title={ctx.secondaryLabel}>
            {ctx.secondaryLabel}
          </span>
        ) : null}
        <span className="t-caption context-condition" title={ctx.conditionLabel}>
          {ctx.conditionLabel}
        </span>
        {prefetch.loadingCount > 0 ? (
          <span className="code-chip neutral" aria-live="polite">
            Prefetching {prefetch.loadingCount}…
          </span>
        ) : prefetch.readyCount > 0 || prefetch.failedCount > 0 ? (
          <span className="code-chip neutral">
            {prefetch.readyCount}/{prefetch.totalEligible} sources cached
            {prefetch.failedCount > 0 ? ` · ${prefetch.failedCount} failed` : ''}
          </span>
        ) : null}
      </div>

      {showInlineSummary ? (
        <div className="context-summary">
          {assessment.classification ? (
            <>
              <span className={`class-badge ${classKey ?? 'vus'}`}>{assessment.classification}</span>
              <span className="t-figure context-points">{formatPoints(assessment.points)} pts</span>
            </>
          ) : isWithheld ? (
            <span className="notice warning context-withheld">
              <strong>Class withheld</strong>
            </span>
          ) : (
            <span className="t-caption context-empty">No class yet</span>
          )}
          <RuleStatusPill status={assessment.status} />
        </div>
      ) : null}

      {showToggle ? (
        <button
          id="btn-context-toggle-interp"
          type="button"
          className="btn secondary sm context-toggle"
          aria-expanded={!collapsed}
          aria-controls="interpretation-pane"
          aria-label={collapsed ? 'Show live interpretation' : 'Hide live interpretation'}
          onClick={onToggleCollapsed}
        >
          {collapsed ? <IconPanelRightOpen size={14} /> : <IconPanelRightClose size={14} />}
          {collapsed ? 'Show panel' : 'Hide panel'}
        </button>
      ) : null}
    </div>
  );
}
