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

/** Whether the editor of this row is open: the page holds it when it gives a draft, otherwise the row does. */
function useEditorOpen({ draft, onUpdateDraft, onClearDraft }: CriterionRowProps) {
  const [localOpen, setLocalOpen] = useState(false);
  function setOpen(next: boolean) {
    setLocalOpen(next);
    if (!onUpdateDraft) return;
    if (!next && onClearDraft) onClearDraft();
    else onUpdateDraft({ expanded: next });
  }
  return [draft ? draft.expanded : localOpen, setOpen] as const;
}

function CriterionSummary({ criterion, applied, decision, countedPoints, isCounted, rivals = [] }: CriterionRowProps) {
  const statusLine = buildStatusLine(criterion, applied, decision, countedPoints, isCounted);
  return (
    <div className="stack-1">
      <div className="row">
        <strong className="t-body strong">{criterion.title}</strong>
        {isGuidedCriterion(criterion) ? <span className="t-caption">Has strength questions</span> : null}
      </div>
      <p className="t-caption">{criterion.description}</p>
      {statusLine ? <span className="t-caption strong ink">{statusLine}</span> : null}
      {!applied && rivals.length > 0 ? (
        <span className="t-caption">Cannot be used with applied {joinCodes(rivals)}.</span>
      ) : null}
      {applied?.reason ? <span className="t-caption">Reason: {applied.reason}</span> : null}
    </div>
  );
}

/** The code with its sign. It is coloured only when the criterion is applied. */
function CodeChip({ code, applied }: { code: string; applied: boolean }) {
  const direction = criterionDirection(code);
  return (
    <span className={`code-chip ${applied ? direction : 'neutral'}`} aria-label={`${code}, ${direction}`}>
      {direction === 'benign' ? '−' : '+'} {code}
    </span>
  );
}

function rowClass(code: string, applied: boolean): string {
  if (!applied) return 'crit-row';
  return `crit-row ${criterionDirection(code) === 'benign' ? 'applied-b' : 'applied-p'}`;
}

export function CriterionRow(props: CriterionRowProps) {
  const { visible, criterion, applied } = props;
  const { code } = criterion;
  const [editorOpen, setEditorOpen] = useEditorOpen(props);
  // Keep an open editor mounted so filtering or switching views preserves unfinished notes.
  if (!visible && !editorOpen) return null;

  return (
    <div style={visible ? undefined : { display: 'none' }} className={rowClass(code, Boolean(applied))} id={`crit-row-${code}`}>
      <div className="crit-main">
        <CodeChip code={code} applied={Boolean(applied)} />
        <CriterionSummary {...props} />
        <CriterionActions
          code={code}
          applied={applied !== undefined}
          discouraged={criterion.discouraged}
          decision={props.decision}
          expanded={editorOpen}
          onExpand={setEditorOpen}
          onRemove={props.onRemove}
          onDecision={props.onDecision}
        />
      </div>

      {editorOpen ? (
        <CriterionEditor
          criterion={criterion}
          initialApplied={applied}
          detail={props.detail}
          sources={props.sources}
          draft={props.draft}
          onUpdateDraft={props.onUpdateDraft}
          checkGuide={props.checkGuide}
          onApply={props.onApply}
          onDone={() => setEditorOpen(false)}
          onCancel={() => setEditorOpen(false)}
        />
      ) : null}
    </div>
  );
}
