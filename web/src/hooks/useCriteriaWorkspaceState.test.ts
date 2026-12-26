import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCriteriaWorkspaceState } from './useCriteriaWorkspaceState';

describe('useCriteriaWorkspaceState', () => {
  it('keeps one draft for each criterion until it is cleared', () => {
    const { result } = renderHook(() => useCriteriaWorkspaceState());
    act(() => result.current.actions.updateDraft('PM2', { reason: 'rare' }));
    act(() => result.current.actions.updateDraft('PM2', { expanded: true }));
    act(() => result.current.actions.updateDraft('PS4', { strength: 'strong' }));
    expect(result.current.state.drafts).toEqual({
      PM2: { expanded: true, reason: 'rare' },
      PS4: { expanded: false, strength: 'strong' },
    });

    act(() => result.current.actions.clearDraft('PM2'));
    expect(result.current.state.drafts).toEqual({ PS4: { expanded: false, strength: 'strong' } });
    const before = result.current.state.drafts;
    act(() => result.current.actions.clearDraft('BA1'));
    expect(result.current.state.drafts).toBe(before);
  });

  it('lets the owner of the view mode decide, and tells it about a change', () => {
    const onChangeViewMode = vi.fn();
    const owned = renderHook(() => useCriteriaWorkspaceState({ viewMode: 'all', onChangeViewMode }));
    act(() => owned.result.current.actions.setViewMode('suggested'));
    expect(onChangeViewMode).toHaveBeenCalledWith('suggested');
    expect(owned.result.current.state.viewMode).toBe('all');

    const own = renderHook(() => useCriteriaWorkspaceState());
    expect(own.result.current.state.viewMode).toBe('guided');
    act(() => own.result.current.actions.setViewMode('suggested'));
    expect(own.result.current.state.viewMode).toBe('suggested');
  });

  it('keeps the same actions between renders', () => {
    const { result, rerender } = renderHook(() => useCriteriaWorkspaceState());
    const before = result.current.actions;
    rerender();
    expect(result.current.actions).toEqual(before);
  });

  it('changes the facts and the kept proposals from their last value', () => {
    const { result } = renderHook(() => useCriteriaWorkspaceState());
    act(() => result.current.actions.setFactsOpen((open) => !open));
    act(() => result.current.actions.setKeptProposals((kept) => new Set([...kept, 'PM2'])));
    act(() => result.current.actions.setKeptProposals((kept) => new Set([...kept, 'PS4'])));
    expect(result.current.state.factsOpen).toBe(true);
    expect([...result.current.state.keptProposals]).toEqual(['PM2', 'PS4']);
  });
});
