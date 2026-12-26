import { flushSync } from 'react-dom';
import { useCriteriaPlan } from '../../hooks/useCriteriaPlan';
import {
  useCachedStepContext,
  useCriteriaWorkspaceState,
  type CriteriaWorkspaceActions,
  type CriteriaWorkspaceState,
} from '../../hooks/useCriteriaWorkspaceState';
import { goToPageStart } from '../../hooks/usePageStart';
import {
  applyCriterionToCase,
  removeCriterionFromCase,
  setFactAnswer,
  setReviewDecision,
} from '../../lib/criteria';
import { chosenToolId } from '../../lib/predictionTool';
import type { Applied, Assessment, CaseFile, Criterion, StepId } from '../../lib/types';
import { checkGuideStrength, type RulesBundle } from '../../reviewEngine';
import { GeneRulesNote } from '../GeneRulesNote';
import { PageFrame } from '../PageFrame';
import { CriteriaRows } from './CriteriaRows';
import { CriteriaGuidedBody } from './CriteriaGuidedBody';
import { CriteriaFilter, CriteriaStepFooter, CriteriaViewSwitch, ReviewProgress } from './CriteriaStepParts';
import { CustomRulesPanel } from './CustomRulesPanel';
import { FactsCard } from './FactsCard';
import { buildHelperActions } from './helperActions';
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

  function openGroup(index: number) {
    // Drawn at once, so that the focused title already has the words of the new group.
    flushSync(() => setGroupIndex(index));
    goToPageStart('page-title-criteria');
  }

  function handleApply(applied: Applied): string | null {
    const err = onTryChange(applyCriterionToCase(caseFile, applied));
    if (!err) clearKept(applied.code);
    return err;
  }

  const helperActions = buildHelperActions({
    caseFile,
    rivalsMap,
    effectiveKept,
    appliedMap,
    onTryChange,
    onApply: handleApply,
    clearKept,
    setKeptProposals,
  });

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
          onNextGroup={() => openGroup(safeIndex + 1)}
          onResult={() => onGoTo('result')}
        />
      }
    >
      <GeneRulesNote gene={caseFile.gene} />

      {plan ? (
        <ReviewProgress
          plan={plan}
          countedTotal={countedTotal}
          referenceCount={activeCriteria.filter((c) => c.discouraged).length}
          suggestAfter={viewMode === 'guided' ? safeIndex : null}
          onSelectGroup={openGroup}
        />
      ) : null}

      {viewMode !== 'all' && bundle ? (
        <FactsCard
          facts={bundle.facts}
          answers={caseFile.review?.facts ?? {}}
          open={factsOpen}
          onToggleOpen={() => setFactsOpen((prev) => !prev)}
          onSetFact={(id, answer) => onTryChange(setFactAnswer(caseFile, id, answer))}
          identity={caseFile.identity}
        />
      ) : null}

      {viewMode === 'suggested' ? (
        <SuggestedView
          items={plan?.suggestedOrder}
          retrievedFindings={stepContext.allFindings}
          predictionTool={chosenToolId(caseFile.review, bundle)}
          onOpenStep={(idx) => {
            setViewMode('guided');
            openGroup(idx);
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
          onSelectGroup={openGroup}
        />
      ) : (
        <CriteriaFilter value={filter} onChange={setFilter} />
      )}

      <CriteriaRows
        hidden={viewMode === 'suggested'}
        criteria={activeCriteria}
        visible={visibleCriteria}
        rows={{
          appliedMap,
          assessedMap,
          decisions,
          detailByCode,
          sources: bundle?.sources,
          rivalsMap,
          drafts,
          actions,
          checkGuide: checkGuideFn,
          onApply: handleApply,
          onRemove: (code) => onTryChange(removeCriterionFromCase(caseFile, code)),
          onDecision: (code, decision) => onTryChange(setReviewDecision(caseFile, code, decision)),
        }}
      />

      <CustomRulesPanel meta={bundle?.meta ?? null} caseFile={caseFile} onLoaded={handleRulesLoaded} />
    </PageFrame>
  );
}
