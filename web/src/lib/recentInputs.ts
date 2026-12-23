import { isMondoId, isValidGeneSymbol, MAX_CONDITION_CHARS, MAX_VARIANT_CHARS, todayUtcDate } from './caseHelpers';
import type { GenomeBuild, Inheritance } from './types';

export const RECENT_OPT_IN_KEY = 'classivar.recentInputs.optIn';
export const RECENT_DATA_KEY = 'classivar.recentInputs.v1';
export const MAX_RECENT_ITEMS = 8;

export interface RecentVariant {
  value: string;
  build?: GenomeBuild;
  gene?: string;
  updatedOn: string;
}

export interface RecentCondition {
  name: string;
  mondo?: string;
  inheritance: Inheritance;
  updatedOn: string;
}

export interface RecentInputsStore {
  variants: RecentVariant[];
  genes: string[];
  conditions: RecentCondition[];
}

const EMPTY_STORE: RecentInputsStore = { variants: [], genes: [], conditions: [] };

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isRecentInputsEnabled(): boolean {
  const storage = safeStorage();
  if (!storage) return false;
  try {
    return storage.getItem(RECENT_OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function readRecentInputs(): RecentInputsStore {
  if (!isRecentInputsEnabled()) return { ...EMPTY_STORE, variants: [], genes: [], conditions: [] };
  const storage = safeStorage();
  if (!storage) return { ...EMPTY_STORE, variants: [], genes: [], conditions: [] };
  try {
    const raw = storage.getItem(RECENT_DATA_KEY);
    if (!raw) return { variants: [], genes: [], conditions: [] };
    const parsed = JSON.parse(raw) as Partial<RecentInputsStore>;
    const variants = Array.isArray(parsed.variants)
      ? parsed.variants.filter((v): v is RecentVariant => Boolean(v && typeof v.value === 'string'))
      : [];
    const genes = Array.isArray(parsed.genes)
      ? parsed.genes.filter((g): g is string => typeof g === 'string' && isValidGeneSymbol(g))
      : [];
    const conditions = Array.isArray(parsed.conditions)
      ? parsed.conditions.filter((c): c is RecentCondition => Boolean(c && typeof c.name === 'string'))
      : [];
    return {
      variants: variants.slice(0, MAX_RECENT_ITEMS),
      genes: genes.slice(0, MAX_RECENT_ITEMS),
      conditions: conditions.slice(0, MAX_RECENT_ITEMS),
    };
  } catch {
    return { variants: [], genes: [], conditions: [] };
  }
}

function writeStore(store: RecentInputsStore): RecentInputsStore {
  const storage = safeStorage();
  if (!storage || !isRecentInputsEnabled()) return { variants: [], genes: [], conditions: [] };
  try {
    storage.setItem(RECENT_DATA_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
  return store;
}

export function setRecentInputsEnabled(enabled: boolean): RecentInputsStore {
  const storage = safeStorage();
  if (!storage) return { variants: [], genes: [], conditions: [] };
  try {
    if (enabled) {
      storage.setItem(RECENT_OPT_IN_KEY, 'true');
      return readRecentInputs();
    }
    storage.removeItem(RECENT_OPT_IN_KEY);
    storage.removeItem(RECENT_DATA_KEY);
  } catch {
    // Ignore storage failures.
  }
  return { variants: [], genes: [], conditions: [] };
}

export function clearRecentInputs(): RecentInputsStore {
  const storage = safeStorage();
  try {
    storage?.removeItem(RECENT_DATA_KEY);
  } catch {
    // Ignore storage failures.
  }
  return { variants: [], genes: [], conditions: [] };
}

export function recordRecentVariant(entry: {
  value: string;
  build?: GenomeBuild;
  gene?: string;
}): RecentInputsStore {
  if (!isRecentInputsEnabled()) return { variants: [], genes: [], conditions: [] };
  const value = entry.value.trim().slice(0, MAX_VARIANT_CHARS);
  if (!value) return readRecentInputs();
  const current = readRecentInputs();
  const key = `${value.toLowerCase()}|${entry.build ?? ''}`;
  const filtered = current.variants.filter((v) => `${v.value.toLowerCase()}|${v.build ?? ''}` !== key);
  const nextItem: RecentVariant = {
    value,
    ...(entry.build ? { build: entry.build } : {}),
    ...(entry.gene?.trim() ? { gene: entry.gene.trim().toUpperCase().slice(0, 40) } : {}),
    updatedOn: todayUtcDate(),
  };
  return writeStore({
    ...current,
    variants: [nextItem, ...filtered].slice(0, MAX_RECENT_ITEMS),
  });
}

export function recordRecentGene(symbol: string): RecentInputsStore {
  if (!isRecentInputsEnabled()) return { variants: [], genes: [], conditions: [] };
  const clean = symbol.trim().toUpperCase().slice(0, 40);
  if (!clean || !isValidGeneSymbol(clean)) return readRecentInputs();
  const current = readRecentInputs();
  const filtered = current.genes.filter((g) => g.toUpperCase() !== clean);
  return writeStore({
    ...current,
    genes: [clean, ...filtered].slice(0, MAX_RECENT_ITEMS),
  });
}

export function recordRecentCondition(entry: {
  name: string;
  mondo?: string;
  inheritance: Inheritance;
}): RecentInputsStore {
  if (!isRecentInputsEnabled()) return { variants: [], genes: [], conditions: [] };
  const name = entry.name.trim().slice(0, MAX_CONDITION_CHARS);
  if (!name) return readRecentInputs();
  const mondo = entry.mondo && isMondoId(entry.mondo) ? entry.mondo.trim().toUpperCase() : undefined;
  const current = readRecentInputs();
  const key = `${name.toLowerCase()}|${mondo ?? ''}|${entry.inheritance}`;
  const filtered = current.conditions.filter(
    (c) => `${c.name.toLowerCase()}|${c.mondo ?? ''}|${c.inheritance}` !== key,
  );
  const nextItem: RecentCondition = {
    name,
    ...(mondo ? { mondo } : {}),
    inheritance: entry.inheritance,
    updatedOn: todayUtcDate(),
  };
  return writeStore({
    ...current,
    conditions: [nextItem, ...filtered].slice(0, MAX_RECENT_ITEMS),
  });
}
