import { useMemo } from 'react';
import { detailToCriterion, dropSettledKeeps } from '../lib/criteria';
import { buildGuidedGroups } from '../lib/guidedGroups';
import type { Assessment, CaseFile, Criterion } from '../lib/types';
import { tryReviewPlan, tryRulesBundle } from '../reviewEngine';
import type { CriteriaWorkspaceState } from './useCriteriaWorkspaceState';

/** Everything the criteria step shows that follows from the case, the rules and the view choices. */
export function useCriteriaPlan(
  caseFile: CaseFile,
  criteriaList: Criterion[],
  assessment: Assessment,
  { viewMode, groupIndex, filter, keptProposals, customBundle }: CriteriaWorkspaceState,
) {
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
  const appliedMap = useMemo(() => new Map(caseFile.today.map((item) => [item.code, item])), [caseFile.today]);
  const assessedMap = useMemo(() => new Map(assessment.items.map((item) => [item.code, item])), [assessment.items]);
  const countedTotal = useMemo(
    () => assessment.items.filter((item) => item.counted).length,
    [assessment.items],
  );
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

  return {
    bundle,
    activeCriteria,
    detailByCode,
    grouped,
    safeIndex,
    plan,
    currentGroup,
    nextGroup: grouped[safeIndex + 1],
    appliedMap,
    assessedMap,
    countedTotal,
    rivalsMap,
    effectiveKept,
    stepObservations,
    visibleCriteria,
  };
}
