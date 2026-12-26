import { useSourceUpdates } from '../hooks/useSourceUpdates';
import { classKeyFromLabel, formatPoints, isAssessmentWithheld } from '../lib/format';
import { readCachedStepContext, type CachedStepContext } from '../lib/prefetch';
import { GENE_HELD_NOTE, heldForGeneLink } from '../lib/steps';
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

/** Shown only while public sources are being checked, or when a check failed. */
function SourceChip({ sources }: { sources: CachedStepContext }) {
  const { loadingCount, failedCount, totalEligible } = sources;
  const failed = failedCount > 0 ? `${failedCount} of ${totalEligible} source checks failed` : null;
  if (loadingCount === 0 && !failed) return null;
  const checking = loadingCount > 0 ? `Checking ${loadingCount} source${loadingCount === 1 ? '' : 's'}…` : null;
  return (
    <span className={`status-chip${failed ? ' failed' : ''}`} aria-live="polite">
      {[checking, failed].filter(Boolean).join(' · ')}
    </span>
  );
}

function CompactClass({ assessment }: { assessment: Assessment }) {
  if (assessment.classification) {
    return (
      <>
        <span className={`class-badge ${classKeyFromLabel(assessment.classification) ?? 'vus'}`}>
          {assessment.classification}
        </span>
        <span className="context-points"><span className="t-figure">{formatPoints(assessment.points)}</span> pts</span>
      </>
    );
  }
  return isAssessmentWithheld(assessment) ? (
    <span className="notice warning context-withheld">
      <strong>Class withheld</strong>
    </span>
  ) : (
    <span className="t-caption context-empty">No class yet</span>
  );
}

function PanelToggle({
  collapsed,
  onToggleCollapsed,
}: Pick<WorkspaceContextBarProps, 'collapsed' | 'onToggleCollapsed'>) {
  return (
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
  );
}

export function WorkspaceContextBar({
  step,
  caseFile,
  assessment,
  collapsed,
  onToggleCollapsed,
}: WorkspaceContextBarProps) {
  useSourceUpdates();
  const ctx = summarizeCaseContext(caseFile);
  const onResult = step === 'result';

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
        <SourceChip sources={readCachedStepContext(caseFile)} />
      </div>

      {onResult ? null : (
        // With the panel open beside the page, a wide window shows the class there instead.
        <div className={`context-summary${collapsed ? '' : ' only-narrow'}`}>
          <CompactClass assessment={assessment} />
          {heldForGeneLink(caseFile, assessment) ? <span className="t-caption">{GENE_HELD_NOTE}</span> : null}
          <RuleStatusPill status={assessment.status} />
        </div>
      )}

      {onResult ? null : <PanelToggle collapsed={collapsed} onToggleCollapsed={onToggleCollapsed} />}
    </div>
  );
}
