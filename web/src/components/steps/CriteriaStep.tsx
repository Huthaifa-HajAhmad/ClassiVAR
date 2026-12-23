import { useMemo } from 'react';
import {
  useCachedStepContext,
  useCriteriaWorkspaceState,
  type CriteriaWorkspaceActions,
  type CriteriaWorkspaceState,
} from '../../hooks/useCriteriaWorkspaceState';
import {
  applyCriterionToCase,
  detailToCriterion,
  dropSettledKeeps,
  formatProgressWords,
  removeCriterionFromCase,
  replaceWithReading,
  setFactAnswer,
  setReviewDecision,
} from '../../lib/criteria';
import type { Applied, Assessment, CaseFile, Criterion, ReviewDecision, StepId, Strength } from '../../lib/types';
import { checkGuideStrength, tryReviewPlan, tryRulesBundle, type RulesBundle } from '../../reviewEngine';
import { IconChevronRight } from '../Icons';
import { PageFrame } from '../PageFrame';
import { buildGuidedGroups, CriteriaGuidedBody } from './CriteriaGuidedBody';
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
  const { viewMode, groupIndex, filter, factsOpen, keptProposals, customBundle, drafts } = ui;
  const { setViewMode, setGroupIndex, setFilter, setFactsOpen, setKeptProposals, setCustomBundle } = actions;
  const stepContext = useCachedStepContext(caseFile);

  const bundle = useMemo(() => customBundle ?? tryRulesBundle(), [customBundle]);
  const activeCriteria = useMemo(
    () => (customBundle ? customBundle.criteria.map(detailToCriterion) : criteriaList),
    [customBundle, criteriaList],
  );
  const detailByCode = useMemo(
    () => new Map((bundle?.criteria ?? []).map((d) => [d.code, d])),
    [bundle],
  );
  const grouped = useMemo(() => buildGuidedGroups(bundle, activeCriteria), [bundle, activeCriteria]);
  const safeIndex = Math.min(groupIndex, Math.max(0, grouped.length - 1));
  const plan = useMemo(() => {
    void bundle; // Recompute when the active rule bundle changes inside WASM.
    return tryReviewPlan(caseFile, safeIndex);
  }, [caseFile, safeIndex, bundle]);
  const currentGroup = grouped[safeIndex];
  const nextGroup = grouped[safeIndex + 1];
  const nextSuggested = plan?.nextStep ?? null;
  const appliedMap = useMemo(() => new Map(caseFile.today.map((item) => [item.code, item])), [caseFile.today]);
  const assessedMap = useMemo(() => new Map(assessment.items.map((item) => [item.code, item])), [assessment.items]);
  const countedTotal = useMemo(
    () => assessment.items.filter((item) => item.counted).length,
    [assessment.items],
  );
  const decisions = caseFile.review?.decisions ?? {};
  const rivalsMap = useMemo(() => plan?.rivals ?? {}, [plan]);
  const effectiveKept = useMemo(() => dropSettledKeeps(keptProposals, rivalsMap), [keptProposals, rivalsMap]);

  const stepObservations = useMemo(() => {
    if (!currentGroup) return [];
    const codes = new Set(currentGroup.items.map((c) => c.code));
    return (caseFile.review?.observations ?? []).filter((obs) => obs.codes.some((code) => codes.has(code)));
  }, [caseFile.review?.observations, currentGroup]);

  const visibleCriteria = useMemo(() => {
    if (viewMode === 'guided') return currentGroup?.items ?? [];
    const q = filter.trim().toLowerCase();
    if (!q) return activeCriteria;
    return activeCriteria.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q),
    );
  }, [viewMode, currentGroup, activeCriteria, filter]);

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
  };

  function handleRulesLoaded(nextBundle: RulesBundle): string | null {
    const err = onTryChange({
      ...caseFile,
      rule_set: { id: nextBundle.meta.id, version: nextBundle.meta.version },
    });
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
      tools={
        <div className="seg" role="group" aria-label="Criteria view mode">
          <button id="btn-criteria-suggested" type="button" aria-pressed={viewMode === 'suggested'} onClick={() => setViewMode('suggested')}>Suggested</button>
          <button id="btn-criteria-guided" type="button" aria-pressed={viewMode === 'guided'} onClick={() => setViewMode('guided')}>Guided</button>
          <button id="btn-criteria-all" type="button" aria-pressed={viewMode === 'all'} onClick={() => setViewMode('all')}>All criteria</button>
        </div>
      }
      footerRight={
        viewMode === 'guided' && nextGroup ? (
          <>
            <span className="t-caption t-figure">{safeIndex + 1} of {grouped.length}</span>
            <button id="btn-next-group" type="button" className="btn primary" onClick={() => setGroupIndex(safeIndex + 1)}>
              Next · {nextGroup.group.label}
              <IconChevronRight size={15} />
            </button>
          </>
        ) : (
          <button id="btn-next-result" type="button" className="btn primary" onClick={() => onGoTo('result')}>
            Continue to Result
            <IconChevronRight size={15} />
          </button>
        )
      }
    >
      {plan ? (
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <span className="t-caption t-figure">
            Review progress: {formatProgressWords(plan.totalProgress)} ({countedTotal} counted —
            not confidence in a class)
          </span>
          {viewMode === 'guided' && nextSuggested && nextSuggested.index !== safeIndex ? (
            <button id="btn-guided-next-suggested" type="button" className="btn quiet sm" onClick={() => setGroupIndex(nextSuggested.index)}>
              Next suggested: {nextSuggested.name}
            </button>
          ) : null}
        </div>
      ) : null}

      {plan?.ruleMismatch && plan.ruleMismatchMessage ? (
        <div className="notice warning" role="alert">
          {plan.ruleMismatchMessage}
        </div>
      ) : null}
      {plan && plan.setAside.length > 0 ? (
        <div className="notice" role="note">
          Set aside from other rules (preserved, not counted): {plan.setAside.join(', ')}.
        </div>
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
        <div className="field">
          <label htmlFor="criteria-search" className="t-label">
            Filter criteria
          </label>
          <input
            id="criteria-search"
            className="input"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search by code (e.g. PVS1) or description…"
            aria-label="Filter criteria by code or description"
          />
        </div>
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
