import { useCriteriaPlan } from '../../hooks/useCriteriaPlan';
import {
  useCachedStepContext,
  useCriteriaWorkspaceState,
  type CriteriaWorkspaceActions,
  type CriteriaWorkspaceState,
} from '../../hooks/useCriteriaWorkspaceState';
import {
  applyCriterionToCase,
  removeCriterionFromCase,
  replaceWithReading,
  setFactAnswer,
  setReviewDecision,
} from '../../lib/criteria';
import { choosePredictionTool, chosenToolId } from '../../lib/predictionTool';
import type { Applied, Assessment, CaseFile, Criterion, ReviewDecision, StepId, Strength } from '../../lib/types';
import { checkGuideStrength, type RulesBundle } from '../../reviewEngine';
import { PageFrame } from '../PageFrame';
import { CriteriaGuidedBody } from './CriteriaGuidedBody';
import { CriteriaFilter, CriteriaStepFooter, CriteriaViewSwitch, ReviewProgress } from './CriteriaStepParts';
import { CriterionRow } from './CriterionRow';
import { CustomRulesPanel } from './CustomRulesPanel';
import { FactsCard } from './FactsCard';
import { SuggestedView } from './SuggestedView';

interface CriteriaStepProps {
  caseFile: CaseFile;
  criteriaList: Criterion[];
  assessment: Assessment;
  uiState?: CriteriaWorkspaceState;
  uiActions?: CriteriaWorkspaceActions;
  onTryChange: (next: CaseFile) => string | null;
  onGoTo: (step: StepId) => void;
}

export function CriteriaStep({
  caseFile,
  criteriaList,
  assessment,
  uiState,
  uiActions,
  onTryChange,
  onGoTo,
}: CriteriaStepProps) {
  const localUi = useCriteriaWorkspaceState();
  const ui = uiState ?? localUi.state;
  const actions = uiActions ?? localUi.actions;
  const { viewMode, filter, factsOpen, drafts } = ui;
  const { setViewMode, setGroupIndex, setFilter, setFactsOpen, setKeptProposals, setCustomBundle } = actions;
  const stepContext = useCachedStepContext(caseFile);

  const {
    bundle,
    activeCriteria,
    detailByCode,
    grouped,
    safeIndex,
    plan,
    currentGroup,
    nextGroup,
    appliedMap,
    assessedMap,
    countedTotal,
    rivalsMap,
    effectiveKept,
    stepObservations,
    visibleCriteria,
  } = useCriteriaPlan(caseFile, criteriaList, assessment, ui);
  const decisions = caseFile.review?.decisions ?? {};

  function clearKept(code: string) {
    setKeptProposals((prev) => {
      const next = new Set(prev);
      next.delete(code);
      return next;
    });
  }

  function handleApply(applied: Applied): string | null {
    const err = onTryChange(applyCriterionToCase(caseFile, applied));
    if (!err) clearKept(applied.code);
    return err;
  }

  const helperActions = {
    rivalsFor: (code: string) => rivalsMap[code] ?? [],
    isKept: (code: string) => effectiveKept.has(code),
    onApply: (code: string, strength: Strength, reason: string) => {
      handleApply({ code, strength, reason });
    },
    onReplace: (rivals: string[], code: string, strength: Strength, reason: string) => {
      if (!onTryChange(replaceWithReading(caseFile, rivals, { code, strength, reason }))) clearKept(code);
    },
    onKeep: (code: string) => setKeptProposals((prev) => new Set(prev).add(code)),
    onReconsider: clearKept,
    onChooseTool: (toolId: string) => {
      onTryChange(choosePredictionTool(caseFile, toolId));
    },
  };

  function handleRulesLoaded(nextBundle: RulesBundle): string | null {
    const err = onTryChange({ ...caseFile, rule_set: nextBundle.reference });
    if (err) return err;
    setCustomBundle(nextBundle.meta.isCustom ? nextBundle : null);
    setGroupIndex(0);
    return null;
  }

  const checkGuideFn = bundle
    ? (code: string, situation: string, geneLevel?: string | null) => {
        try {
          return checkGuideStrength(code, situation, geneLevel);
        } catch {
          return null;
        }
      }
    : undefined;

  const pageTitle =
    viewMode === 'guided' && currentGroup
      ? currentGroup.group.question
      : viewMode === 'suggested'
        ? 'Suggested review order'
        : 'All ACMG/AMP criteria';

  return (
    <PageFrame
      step="criteria"
      title={pageTitle}
      assessment={assessment}
      onGoTo={onGoTo}
      tools={<CriteriaViewSwitch viewMode={viewMode} onChange={setViewMode} />}
      footerRight={
        <CriteriaStepFooter
          next={viewMode === 'guided' ? nextGroup : undefined}
          position={`${safeIndex + 1} of ${grouped.length}`}
          onNextGroup={() => setGroupIndex(safeIndex + 1)}
          onResult={() => onGoTo('result')}
        />
      }
    >
      {plan ? (
        <ReviewProgress
          plan={plan}
          countedTotal={countedTotal}
          suggestAfter={viewMode === 'guided' ? safeIndex : null}
          onSelectGroup={setGroupIndex}
        />
      ) : null}

      {viewMode !== 'all' && bundle ? (
        <FactsCard
          facts={bundle.facts}
          answers={caseFile.review?.facts ?? {}}
          open={factsOpen}
          onToggleOpen={() => setFactsOpen((prev) => !prev)}
          onSetFact={(id, answer) => onTryChange(setFactAnswer(caseFile, id, answer))}
        />
      ) : null}

      {viewMode === 'suggested' ? (
        <SuggestedView
          items={plan?.suggestedOrder}
          retrievedFindings={stepContext.allFindings}
          predictionTool={chosenToolId(caseFile.review, bundle)}
          onOpenStep={(idx) => {
            setGroupIndex(idx);
            setViewMode('guided');
          }}
          onShowAll={() => setViewMode('all')}
        />
      ) : viewMode === 'guided' ? (
        <CriteriaGuidedBody
          grouped={grouped}
          safeIndex={safeIndex}
          appliedMap={appliedMap}
          decisions={decisions}
          stepPlan={plan?.steps[safeIndex]}
          observations={stepObservations}
          retrievedByCategory={stepContext.byCategory}
          bundle={bundle}
          caseFile={caseFile}
          ba1Exception={plan?.ba1Exception ?? false}
          helperActions={helperActions}
          onSelectGroup={setGroupIndex}
        />
      ) : (
        <CriteriaFilter value={filter} onChange={setFilter} />
      )}

      <div className="crit-list" style={viewMode === 'suggested' ? { display: 'none' } : undefined}>
        {[...visibleCriteria, ...activeCriteria.filter(c => !visibleCriteria.includes(c))].map((criterion) => {
          const assessed = assessedMap.get(criterion.code);
          return (
            <CriterionRow
              key={criterion.code}
              visible={visibleCriteria.includes(criterion)}
              criterion={criterion}
              applied={appliedMap.get(criterion.code)}
              decision={decisions[criterion.code]}
              countedPoints={assessed?.points}
              isCounted={assessed?.counted}
              detail={detailByCode.get(criterion.code)}
              sources={bundle?.sources}
              rivals={rivalsMap[criterion.code]}
              draft={drafts[criterion.code]}
              onUpdateDraft={(patch) => actions.updateDraft(criterion.code, patch)}
              onClearDraft={() => actions.clearDraft(criterion.code)}
              checkGuide={checkGuideFn}
              onApply={handleApply}
              onRemove={(code) => onTryChange(removeCriterionFromCase(caseFile, code))}
              onDecision={(code, decision: ReviewDecision | null) =>
                onTryChange(setReviewDecision(caseFile, code, decision))
              }
            />
          );
        })}
        {visibleCriteria.length === 0 ? (
          <p className="t-body" style={{ color: 'var(--muted-foreground)' }}>
            No criteria match your filter.
          </p>
        ) : null}
      </div>

      <CustomRulesPanel meta={bundle?.meta ?? null} caseFile={caseFile} onLoaded={handleRulesLoaded} />
    </PageFrame>
  );
}
