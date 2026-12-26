import { useState } from 'react';
import {
  clearRecentInputs,
  isRecentInputsEnabled,
  readRecentInputs,
  recordRecentCondition,
  recordRecentGene,
  recordRecentVariant,
  setRecentInputsEnabled,
  type RecentInputsStore,
} from '../lib/recentInputs';

/** The recent inputs of this browser. Nothing is kept until the curator switches this on. */
export function useRecentInputs() {
  const [enabled, setEnabled] = useState<boolean>(isRecentInputsEnabled);
  const [recents, setRecents] = useState<RecentInputsStore>(readRecentInputs);

  return {
    enabled,
    recents,
    toggle: (next: boolean) => {
      setEnabled(next);
      setRecents(setRecentInputsEnabled(next));
    },
    clear: () => setRecents(clearRecentInputs()),
    rememberVariant: (entry: Parameters<typeof recordRecentVariant>[0]) => {
      if (enabled) setRecents(recordRecentVariant(entry));
    },
    rememberGene: (gene: string) => {
      if (enabled && gene) setRecents(recordRecentGene(gene));
    },
    rememberCondition: (condition: Parameters<typeof recordRecentCondition>[0]) => {
      if (enabled && condition.name.trim()) setRecents(recordRecentCondition(condition));
    },
  };
}
