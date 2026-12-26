import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Assessment, CaseFile } from '../lib/types';
import { REAL_RYR1_CASE, SAMPLE_CRITERIA } from '../test-fixtures/realCase';
import { BUILTIN_CLASS_MIN_POINTS } from '../test-fixtures/variantIntake';
import { useCriteriaPlan } from './useCriteriaPlan';
import type { CriteriaWorkspaceState } from './useCriteriaWorkspaceState';

const assessment: Assessment = {
  status: 'UNVERIFIED rules v0.18.0-draft', points: 1, classification: null, reasons: [], warnings: [],
  items: [{ code: 'PM2', points: 1, counted: true }, { code: 'PP5', points: 0, counted: false }],
  classMinPoints: BUILTIN_CLASS_MIN_POINTS,
};

function plan(view: Partial<CriteriaWorkspaceState>, caseFile: CaseFile = REAL_RYR1_CASE) {
  const state: CriteriaWorkspaceState = {
    viewMode: 'guided', groupIndex: 0, filter: '', factsOpen: false,
    keptProposals: new Set(), customBundle: null, drafts: {}, ...view,
  };
  return renderHook(() => useCriteriaPlan(caseFile, SAMPLE_CRITERIA, assessment, state)).result.current;
}
const visible = (view: Partial<CriteriaWorkspaceState>) => plan(view).visibleCriteria.map((c) => c.code);

describe('useCriteriaPlan', () => {
  it('searches the code, the title and the description, without regard to case', () => {
    expect(visible({ viewMode: 'all', filter: ' pvs1 ' })).toEqual(['PVS1']);
    expect(visible({ viewMode: 'all', filter: 'LOSS-OF-FUNCTION' })).toEqual(['PVS1']);
    expect(visible({ viewMode: 'all', filter: 'population databases' })).toEqual(['PM2']);
    expect(visible({ viewMode: 'all', filter: 'nothing like this' })).toEqual([]);
    expect(visible({ viewMode: 'all', filter: '  ' })).toEqual(SAMPLE_CRITERIA.map((c) => c.code));
  });

  it('shows the criteria of the open group in the guided view and ignores the search there', () => {
    const { grouped } = plan({});
    expect(grouped.length).toBeGreaterThan(1);
    grouped.forEach((group, groupIndex) => {
      expect(visible({ groupIndex, filter: 'x' })).toEqual(group.items.map((c) => c.code));
    });
  });

  it('stays on the last group when the index is too high', () => {
    const { grouped, safeIndex, currentGroup, nextGroup } = plan({ groupIndex: 99 });
    expect(safeIndex).toBe(grouped.length - 1);
    expect(currentGroup).toBe(grouped[safeIndex]);
    expect(nextGroup).toBeUndefined();
    expect(plan({}).nextGroup?.group.id).toBe(grouped[1]!.group.id);
  });

  it('lists the observations that name a criterion of the open group', () => {
    const codes = new Set(REAL_RYR1_CASE.review!.observations![0]!.codes);
    const { grouped } = plan({});
    grouped.forEach((group, groupIndex) => {
      const expected = group.items.some((c) => codes.has(c.code)) ? 1 : 0;
      expect(plan({ groupIndex }).stepObservations, group.group.id).toHaveLength(expected);
    });
    expect(plan({}, { ...REAL_RYR1_CASE, review: undefined }).stepObservations).toEqual([]);
  });

  it('finds the evidence of a criterion and counts only what is counted', () => {
    const { appliedMap, assessedMap, countedTotal, detailByCode } = plan({});
    expect(appliedMap.get('PS4')?.strength).toBe('strong');
    expect(assessedMap.get('PP5')?.counted).toBe(false);
    expect(countedTotal).toBe(1);
    expect(detailByCode.get('PM2')?.code).toBe('PM2');
  });
});
