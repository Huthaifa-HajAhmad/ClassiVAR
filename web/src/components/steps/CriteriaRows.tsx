import type { CriteriaWorkspaceActions, CriterionEditorDraft } from '../../hooks/useCriteriaWorkspaceState';
import type { Applied, Criterion, ReviewDecision } from '../../lib/types';
import type { CriterionDetail, GuideStrengthResult, RuleSource } from '../../reviewEngine';
import { SignLegend } from './CriteriaStepParts';
import { CriterionRow } from './CriterionRow';

interface RowContext {
  appliedMap: Map<string, Applied>;
  assessedMap: Map<string, { points?: number; counted?: boolean }>;
  decisions: Record<string, ReviewDecision>;
  detailByCode: Map<string, CriterionDetail>;
  sources?: RuleSource[];
  rivalsMap: Record<string, string[]>;
  drafts: Record<string, CriterionEditorDraft>;
  actions: CriteriaWorkspaceActions;
  checkGuide?: (code: string, situation: string, geneLevel?: string | null) => GuideStrengthResult | null;
  onApply: (applied: Applied) => string | null;
  onRemove: (code: string) => void;
  onDecision: (code: string, decision: ReviewDecision | null) => void;
}

/** Every criterion stays in the list: a hidden row with an open editor keeps its unfinished note. */
export function CriteriaRows({
  hidden,
  criteria,
  visible,
  rows,
}: {
  hidden: boolean;
  criteria: Criterion[];
  visible: Criterion[];
  rows: RowContext;
}) {
  const { appliedMap, assessedMap, decisions, detailByCode, rivalsMap, drafts, actions } = rows;
  return (
    <div className="stack">
      {hidden ? null : <SignLegend />}
      <div className="crit-list" style={hidden ? { display: 'none' } : undefined}>
        {[...visible, ...criteria.filter((c) => !visible.includes(c))].map((criterion) => {
          const { code } = criterion;
          const assessed = assessedMap.get(code);
          return (
            <CriterionRow
              key={code}
              visible={visible.includes(criterion)}
              criterion={criterion}
              applied={appliedMap.get(code)}
              decision={decisions[code]}
              countedPoints={assessed?.points}
              isCounted={assessed?.counted}
              detail={detailByCode.get(code)}
              sources={rows.sources}
              rivals={rivalsMap[code]}
              draft={drafts[code]}
              onUpdateDraft={(patch) => actions.updateDraft(code, patch)}
              onClearDraft={() => actions.clearDraft(code)}
              checkGuide={rows.checkGuide}
              onApply={rows.onApply}
              onRemove={rows.onRemove}
              onDecision={rows.onDecision}
            />
          );
        })}
        {visible.length === 0 ? <p className="t-body muted">No criteria match your filter.</p> : null}
      </div>
    </div>
  );
}
