import { useCallback, useEffect, useMemo, useState } from 'react';
import { subscribeLookupCache } from '../lib/api';
import { readCachedStepContext, subscribePrefetchState } from '../lib/prefetch';
import type { CaseFile, CriteriaViewMode, Strength } from '../lib/types';
import type { RulesBundle } from '../reviewEngine';

export interface CriterionEditorDraft {
  expanded: boolean;
  strength?: Strength;
  geneLevel?: string;
  situation?: string;
  reason?: string;
}

export interface CriteriaWorkspaceState {
  viewMode: CriteriaViewMode;
  groupIndex: number;
  filter: string;
  factsOpen: boolean;
  keptProposals: Set<string>;
  customBundle: RulesBundle | null;
  drafts: Record<string, CriterionEditorDraft>;
}

export interface CriteriaWorkspaceActions {
  setViewMode: (mode: CriteriaViewMode) => void;
  setGroupIndex: (index: number) => void;
  setFilter: (filter: string) => void;
  setFactsOpen: (updater: (prev: boolean) => boolean) => void;
  setKeptProposals: (updater: (prev: Set<string>) => Set<string>) => void;
  setCustomBundle: (bundle: RulesBundle | null) => void;
  updateDraft: (code: string, patch: Partial<CriterionEditorDraft>) => void;
  clearDraft: (code: string) => void;
}

interface ViewModeOwner {
  viewMode?: CriteriaViewMode;
  onChangeViewMode?: (mode: CriteriaViewMode) => void;
}

/** The view of the criteria step: the owner's choice when it gives one, otherwise kept here. */
function useViewMode(owner?: ViewModeOwner) {
  const [localViewMode, setLocalViewMode] = useState<CriteriaViewMode>(owner?.viewMode ?? 'guided');
  const viewMode = owner?.viewMode ?? localViewMode;
  const onChangeViewMode = owner?.onChangeViewMode;
  const setViewMode = useCallback(
    (mode: CriteriaViewMode) => {
      setLocalViewMode(mode);
      onChangeViewMode?.(mode);
    },
    [onChangeViewMode],
  );
  return { viewMode, setViewMode };
}

/** The unfinished input of each criterion editor, by criterion code. */
function useCriterionDrafts() {
  const [drafts, setDrafts] = useState<Record<string, CriterionEditorDraft>>({});

  const updateDraft = useCallback((code: string, patch: Partial<CriterionEditorDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [code]: { ...(prev[code] ?? { expanded: false }), ...patch },
    }));
  }, []);

  const clearDraft = useCallback((code: string) => {
    setDrafts((prev) => {
      if (!(code in prev)) return prev;
      const next = { ...prev };
      delete next[code];
      return next;
    });
  }, []);

  return { drafts, updateDraft, clearDraft };
}

export function useCriteriaWorkspaceState(options?: ViewModeOwner): {
  state: CriteriaWorkspaceState;
  actions: CriteriaWorkspaceActions;
} {
  const { viewMode, setViewMode } = useViewMode(options);
  const { drafts, updateDraft, clearDraft } = useCriterionDrafts();
  const [groupIndex, setGroupIndex] = useState(0);
  const [filter, setFilter] = useState('');
  const [factsOpen, setFactsOpenState] = useState(false);
  const [keptProposals, setKeptProposalsState] = useState<Set<string>>(() => new Set());
  const [customBundle, setCustomBundle] = useState<RulesBundle | null>(null);

  const setFactsOpen = useCallback((updater: (prev: boolean) => boolean) => {
    setFactsOpenState(updater);
  }, []);

  const setKeptProposals = useCallback((updater: (prev: Set<string>) => Set<string>) => {
    setKeptProposalsState(updater);
  }, []);

  return {
    state: { viewMode, groupIndex, filter, factsOpen, keptProposals, customBundle, drafts },
    actions: {
      setViewMode,
      setGroupIndex,
      setFilter,
      setFactsOpen,
      setKeptProposals,
      setCustomBundle,
      updateDraft,
      clearDraft,
    },
  };
}

export function useCachedStepContext(caseFile: CaseFile) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const u1 = subscribeLookupCache(bump);
    const u2 = subscribePrefetchState(bump);
    return () => {
      u1();
      u2();
    };
  }, []);
  const stepContext = useMemo(() => {
    void tick;
    return readCachedStepContext(caseFile);
  }, [caseFile, tick]);
  const allFindings = useMemo(
    () => [
      ...stepContext.byCategory.population,
      ...stepContext.byCategory.predictors,
      ...stepContext.byCategory['variant-type'],
    ],
    [stepContext],
  );
  return { ...stepContext, allFindings };
}
