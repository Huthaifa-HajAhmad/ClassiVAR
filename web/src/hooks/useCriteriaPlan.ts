import { useMemo } from 'react';
import { detailToCriterion, dropSettledKeeps } from '../lib/criteria';
import { buildGuidedGroups, observationsForCriteria, searchCriteria } from '../lib/guidedGroups';
import type { Assessment, CaseFile, Criterion } from '../lib/types';
import { tryReviewPlan, tryRulesBundle, type RulesBundle } from '../reviewEngine';
import type { CriteriaWorkspaceState } from './useCriteriaWorkspaceState';

/** The active rules in review order, and the group of criteria that is open. */
function useRuleGroups(customBundle: RulesBundle | null, criteriaList: Criterion[], groupIndex: number) {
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
  return {
    bundle,
    activeCriteria,
    detailByCode,
    grouped,
    safeIndex,
    currentGroup: grouped[safeIndex],
    nextGroup: grouped[safeIndex + 1],
  };
}

/** What the curator applied and how the engine scored it, by criterion code. */
function useEvidenceByCode(caseFile: CaseFile, assessment: Assessment) {
  const appliedMap = useMemo(() => new Map(caseFile.today.map((item) => [item.code, item])), [caseFile.today]);
  const assessedMap = useMemo(() => new Map(assessment.items.map((item) => [item.code, item])), [assessment.items]);
  const countedTotal = useMemo(
    () => assessment.items.filter((item) => item.counted).length,
    [assessment.items],
  );
  return { appliedMap, assessedMap, countedTotal };
}

/** Everything the criteria step shows that follows from the case, the rules and the view choices. */
export function useCriteriaPlan(
  caseFile: CaseFile,
  criteriaList: Criterion[],
  assessment: Assessment,
  { viewMode, groupIndex, filter, keptProposals, customBundle }: CriteriaWorkspaceState,
) {
  const rules = useRuleGroups(customBundle, criteriaList, groupIndex);
  const { bundle, activeCriteria, safeIndex, currentGroup } = rules;
  const evidence = useEvidenceByCode(caseFile, assessment);
  const plan = useMemo(() => {
    void bundle; // Recompute when the active rule bundle changes inside WASM.
    return tryReviewPlan(caseFile, safeIndex);
  }, [caseFile, safeIndex, bundle]);
  const rivalsMap = useMemo(() => plan?.rivals ?? {}, [plan]);
  const effectiveKept = useMemo(() => dropSettledKeeps(keptProposals, rivalsMap), [keptProposals, rivalsMap]);

  const observations = caseFile.review?.observations;
  const stepObservations = useMemo(
    () => observationsForCriteria(observations ?? [], currentGroup?.items ?? []),
    [observations, currentGroup],
  );
  const visibleCriteria = useMemo(
    () => (viewMode === 'guided' ? (currentGroup?.items ?? []) : searchCriteria(activeCriteria, filter)),
    [viewMode, currentGroup, activeCriteria, filter],
  );

  return { ...rules, ...evidence, plan, rivalsMap, effectiveKept, stepObservations, visibleCriteria };
}
