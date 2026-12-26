import { useCriteriaReview, type CriteriaReview, type CriteriaReviewInput } from '../../hooks/useCriteriaReview';
import { chosenToolId } from '../../lib/predictionTool';
import type { StepId } from '../../lib/types';
import { tryCheckGuideStrength } from '../../reviewEngine';
import { GeneRulesNote } from '../GeneRulesNote';
import { PageFrame } from '../PageFrame';
import { CriteriaGuidedBody } from './CriteriaGuidedBody';
import { CriteriaRows } from './CriteriaRows';
import { CriteriaFilter, CriteriaStepFooter, CriteriaViewSwitch, ReviewProgress } from './CriteriaStepParts';
import { CustomRulesPanel } from './CustomRulesPanel';
import { FactsCard } from './FactsCard';
import { buildHelperActions } from './helperActions';
import { SuggestedView } from './SuggestedView';

interface CriteriaStepProps extends CriteriaReviewInput {
  onGoTo: (step: StepId) => void;
}

interface ReviewProps {
  review: CriteriaReview;
}

function pageTitle({ ui: { viewMode }, currentGroup }: CriteriaReview): string {
  if (viewMode === 'guided' && currentGroup) return currentGroup.group.question;
  return viewMode === 'suggested' ? 'Suggested review order' : 'All ACMG/AMP criteria';
}

function Progress({ review }: ReviewProps) {
  if (!review.plan) return null;
  return (
    <ReviewProgress
      plan={review.plan}
      countedTotal={review.countedTotal}
      referenceCount={review.activeCriteria.filter((c) => c.discouraged).length}
      suggestAfter={review.ui.viewMode === 'guided' ? review.safeIndex : null}
      onSelectGroup={review.openGroup}
    />
  );
}

/** Questions about the variant. The answers only change the order and the hints, so the full list does not ask them. */
function VariantFacts({ review }: ReviewProps) {
  const { bundle, caseFile, ui, actions } = review;
  if (ui.viewMode === 'all' || !bundle) return null;
  return (
    <FactsCard
      facts={bundle.facts}
      answers={caseFile.review?.facts ?? {}}
      open={ui.factsOpen}
      onToggleOpen={() => actions.setFactsOpen((prev) => !prev)}
      onSetFact={review.answerFact}
      identity={caseFile.identity}
    />
  );
}

function SuggestedSteps({ review }: ReviewProps) {
  const { actions, bundle, caseFile, found, plan } = review;
  return (
    <SuggestedView
      items={plan?.suggestedOrder}
      retrievedFindings={found.allFindings}
      predictionTool={chosenToolId(caseFile.review, bundle)}
      onOpenStep={(index) => {
        actions.setViewMode('guided');
        review.openGroup(index);
      }}
      onShowAll={() => actions.setViewMode('all')}
    />
  );
}

function OpenGroup({ review }: ReviewProps) {
  const { appliedMap, caseFile, plan, safeIndex } = review;
  return (
    <CriteriaGuidedBody
      grouped={review.grouped}
      safeIndex={safeIndex}
      appliedMap={appliedMap}
      decisions={review.decisions}
      stepPlan={plan?.steps[safeIndex]}
      observations={review.stepObservations}
      retrievedByCategory={review.found.byCategory}
      bundle={review.bundle}
      caseFile={caseFile}
      ba1Exception={plan?.ba1Exception ?? false}
      helperActions={buildHelperActions({
        caseFile,
        rivalsMap: review.rivalsMap,
        effectiveKept: review.effectiveKept,
        appliedMap,
        onTryChange: review.onTryChange,
        onApply: review.applyCriterion,
        clearKept: review.clearKept,
        setKeptProposals: review.actions.setKeptProposals,
      })}
      onSelectGroup={review.openGroup}
    />
  );
}

/** The part above the list of criteria that differs between the three views. */
function ViewTools({ review }: ReviewProps) {
  const { viewMode, filter } = review.ui;
  if (viewMode === 'suggested') return <SuggestedSteps review={review} />;
  if (viewMode === 'guided') return <OpenGroup review={review} />;
  return <CriteriaFilter value={filter} onChange={review.actions.setFilter} />;
}

function CriteriaList({ review }: ReviewProps) {
  const { appliedMap, assessedMap, bundle, decisions, detailByCode, rivalsMap, actions, ui } = review;
  return (
    <CriteriaRows
      hidden={ui.viewMode === 'suggested'}
      criteria={review.activeCriteria}
      visible={review.visibleCriteria}
      rows={{
        appliedMap,
        assessedMap,
        decisions,
        detailByCode,
        sources: bundle?.sources,
        rivalsMap,
        drafts: ui.drafts,
        actions,
        checkGuide: bundle ? tryCheckGuideStrength : undefined,
        onApply: review.applyCriterion,
        onRemove: review.removeCriterion,
        onDecision: review.decide,
      }}
    />
  );
}

export function CriteriaStep({ onGoTo, ...input }: CriteriaStepProps) {
  const review = useCriteriaReview(input);
  const { caseFile, ui: { viewMode }, safeIndex } = review;

  return (
    <PageFrame
      step="criteria"
      title={pageTitle(review)}
      assessment={input.assessment}
      onGoTo={onGoTo}
      tools={<CriteriaViewSwitch viewMode={viewMode} onChange={review.actions.setViewMode} />}
      footerRight={
        <CriteriaStepFooter
          next={viewMode === 'guided' ? review.nextGroup : undefined}
          position={`${safeIndex + 1} of ${review.grouped.length}`}
          onNextGroup={() => review.openGroup(safeIndex + 1)}
          onResult={() => onGoTo('result')}
        />
      }
    >
      <GeneRulesNote gene={caseFile.gene} />
      <Progress review={review} />
      <VariantFacts review={review} />
      <ViewTools review={review} />
      <CriteriaList review={review} />
      <CustomRulesPanel meta={review.bundle?.meta ?? null} caseFile={caseFile} onLoaded={review.acceptRules} />
    </PageFrame>
  );
}
