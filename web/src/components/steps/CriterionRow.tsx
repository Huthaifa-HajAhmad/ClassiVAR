import { useState } from 'react';
import type { CriterionEditorDraft } from '../../hooks/useCriteriaWorkspaceState';
import {
  criterionDirection,
  DISCOURAGED_CODES,
  formatStrength,
  isGuidedCriterion,
  joinCodes,
  strengthPoints,
} from '../../lib/criteria';
import { formatPoints } from '../../lib/format';
import type { Applied, Criterion, ReviewDecision } from '../../lib/types';
import type { CriterionDetail, GuideStrengthResult, RuleSource } from '../../reviewEngine';
import { CriterionEditor } from './CriterionEditor';

interface CriterionRowProps {
  visible: boolean;
  criterion: Criterion;
  applied?: Applied;
  decision?: ReviewDecision;
  countedPoints?: number;
  isCounted?: boolean;
  detail?: CriterionDetail;
  sources?: RuleSource[];
  rivals?: string[];
  draft?: CriterionEditorDraft;
  onUpdateDraft?: (patch: Partial<CriterionEditorDraft>) => void;
  onClearDraft?: () => void;
  checkGuide?: (code: string, situation: string, geneLevel?: string | null) => GuideStrengthResult | null;
  onApply: (applied: Applied) => string | null;
  onRemove: (code: string) => void;
  onDecision: (code: string, decision: ReviewDecision | null) => void;
}

function buildStatusLine(
  criterion: Criterion,
  applied: Applied | undefined,
  decision: ReviewDecision | undefined,
  countedPoints: number | undefined,
  isCounted: boolean | undefined,
): string | null {
  if (applied) {
    if (isCounted === false) return `Listed · ${formatStrength(applied.strength)} · not counted`;
    const pts = countedPoints ?? strengthPoints(criterion.code, applied.strength);
    return `Applied · ${formatStrength(applied.strength)} · ${formatPoints(pts)}`;
  }
  if (decision === 'does_not_apply') return 'Does not apply';
  if (decision === 'deferred') return 'Deferred · still open';
  if (DISCOURAGED_CODES.has(criterion.code)) return 'Reference only (not counted in new assessments)';
  return null;
}

export function CriterionRow({
  visible,
  criterion,
  applied,
  decision,
  countedPoints,
  isCounted,
  detail,
  sources,
  rivals,
  draft,
  onUpdateDraft,
  onClearDraft,
  checkGuide,
  onApply,
  onRemove,
  onDecision,
}: CriterionRowProps) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = draft ? draft.expanded : localExpanded;
  const setExpanded = (next: boolean) => {
    setLocalExpanded(next);
    if (onUpdateDraft) {
      if (!next && onClearDraft) onClearDraft();
      else onUpdateDraft({ expanded: next });
    }
  };
  // Keep an open editor mounted so filtering or switching views preserves unfinished notes.
  if (!visible && !expanded) return null;
  const direction = criterionDirection(criterion.code);
  const guided = isGuidedCriterion(criterion);
  const statusLine = buildStatusLine(criterion, applied, decision, countedPoints, isCounted);
  const rowClass = applied
    ? `crit-row ${direction === 'benign' ? 'applied-b' : 'applied-p'}`
    : 'crit-row';

  return (
    <div style={visible ? undefined : { display: 'none' }} className={rowClass} id={`crit-row-${criterion.code}`}>
      <div className="crit-main">
        <span
          className={`code-chip ${applied ? direction : 'neutral'}`}
          aria-label={`${criterion.code}, ${direction}`}
        >
          {direction === 'benign' ? '−' : '+'} {criterion.code}
        </span>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
          <div className="row">
            <strong className="t-body" style={{ fontWeight: 600 }}>
              {criterion.title}
            </strong>
            {guided ? <span className="t-caption">· Guided</span> : null}
          </div>
          <p className="t-caption">{criterion.description}</p>
          {statusLine ? (
            <span className="t-caption" style={{ color: 'var(--foreground)', fontWeight: 600 }}>
              {statusLine}
            </span>
          ) : null}
          {!applied && rivals && rivals.length > 0 ? (
            <span className="t-caption">
              Cannot be used with applied {joinCodes(rivals)}.
            </span>
          ) : null}
          {applied?.reason ? <span className="t-caption">Reason: {applied.reason}</span> : null}
        </div>

        <div className="row">
          {applied ? (
            <>
              <button
                id={`btn-edit-${criterion.code}`}
                type="button"
                className="btn quiet sm"
                onClick={() => setExpanded(true)}
                aria-label={`Change ${criterion.code}`}
              >
                Change
              </button>
              <button
                id={`btn-remove-${criterion.code}`}
                type="button"
                className="btn quiet sm"
                onClick={() => onRemove(criterion.code)}
                aria-label={`Remove ${criterion.code}`}
              >
                Remove
              </button>
            </>
          ) : (
            <>
              <button
                id={`btn-dna-${criterion.code}`}
                type="button"
                className="btn quiet sm"
                aria-pressed={decision === 'does_not_apply'}
                onClick={() =>
                  onDecision(criterion.code, decision === 'does_not_apply' ? null : 'does_not_apply')
                }
              >
                Does not apply
              </button>
              <button
                id={`btn-defer-${criterion.code}`}
                type="button"
                className="btn quiet sm"
                aria-pressed={decision === 'deferred'}
                onClick={() =>
                  onDecision(criterion.code, decision === 'deferred' ? null : 'deferred')
                }
              >
                Defer
              </button>
              <button
                id={`btn-review-${criterion.code}`}
                type="button"
                className="btn secondary sm"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                Review
              </button>
            </>
          )}
        </div>
      </div>

      {expanded ? (
        <CriterionEditor
          criterion={criterion}
          initialApplied={applied}
          detail={detail}
          sources={sources}
          draft={draft}
          onUpdateDraft={onUpdateDraft}
          checkGuide={checkGuide}
          onApply={onApply}
          onDone={() => setExpanded(false)}
          onCancel={() => setExpanded(false)}
        />
      ) : null}
    </div>
  );
}
