import { useState } from 'react';
import type { CriterionEditorDraft } from '../../hooks/useCriteriaWorkspaceState';
import {
  criterionDirection,
  formatStrength,
  isGuidedCriterion,
  joinCodes,
} from '../../lib/criteria';
import { formatPoints } from '../../lib/format';
import type { Applied, Criterion, ReviewDecision } from '../../lib/types';
import type { CriterionDetail, GuideStrengthResult, RuleSource } from '../../reviewEngine';
import { CriterionActions } from './CriterionActions';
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
    const applies = `Applied · ${formatStrength(applied.strength)}`;
    return countedPoints === undefined ? applies : `${applies} · ${formatPoints(countedPoints)}`;
  }
  if (decision === 'does_not_apply') return 'Does not apply';
  if (decision === 'deferred') return 'Deferred · still open';
  if (criterion.discouraged) return 'Reference only (not counted in new assessments)';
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

        <div className="stack-1">
          <div className="row">
            <strong className="t-body strong">
              {criterion.title}
            </strong>
            {guided ? <span className="t-caption">Has strength questions</span> : null}
          </div>
          <p className="t-caption">{criterion.description}</p>
          {statusLine ? (
            <span className="t-caption strong ink">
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

        <CriterionActions
          code={criterion.code}
          applied={applied !== undefined}
          discouraged={criterion.discouraged}
          decision={decision}
          expanded={expanded}
          onExpand={setExpanded}
          onRemove={onRemove}
          onDecision={onDecision}
        />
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
