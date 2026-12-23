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

export function useCriteriaWorkspaceState(options?: {
  viewMode?: CriteriaViewMode;
  onChangeViewMode?: (mode: CriteriaViewMode) => void;
}): {
  state: CriteriaWorkspaceState;
  actions: CriteriaWorkspaceActions;
} {
  const [localViewMode, setLocalViewMode] = useState<CriteriaViewMode>(options?.viewMode ?? 'guided');
  const viewMode = options?.viewMode ?? localViewMode;
  const onChangeViewMode = options?.onChangeViewMode;
  const setViewMode = useCallback(
    (mode: CriteriaViewMode) => {
      setLocalViewMode(mode);
      onChangeViewMode?.(mode);
    },
    [onChangeViewMode],
  );
  const [groupIndex, setGroupIndex] = useState(0);
  const [filter, setFilter] = useState('');
  const [factsOpen, setFactsOpenState] = useState(false);
  const [keptProposals, setKeptProposalsState] = useState<Set<string>>(() => new Set());
  const [customBundle, setCustomBundle] = useState<RulesBundle | null>(null);
  const [drafts, setDrafts] = useState<Record<string, CriterionEditorDraft>>({});

  const setFactsOpen = useCallback((updater: (prev: boolean) => boolean) => {
    setFactsOpenState(updater);
  }, []);

  const setKeptProposals = useCallback((updater: (prev: Set<string>) => Set<string>) => {
    setKeptProposalsState(updater);
  }, []);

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
