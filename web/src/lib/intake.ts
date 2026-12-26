import type { GeneLink } from '../generated/lookup';
import type {
  CaseFile,
  GeneDecision,
  Inheritance,
  LookupEndpoint,
  LookupResponse,
} from './types';
import { recognizeVariantNotation } from './variantNotation';

export { recognizeVariantNotation } from './variantNotation';

export type ValueProvenance = 'entered' | 'retrieved' | 'suggested' | 'confirmed';

export const PROVENANCE_LABELS: Record<ValueProvenance, string> = {
  entered: 'Entered',
  retrieved: 'Retrieved',
  suggested: 'Suggested',
  confirmed: 'Confirmed',
};

export const INHERITANCE_LABELS: Record<Inheritance, string> = {
  autosomal_dominant: 'Autosomal dominant',
  autosomal_recessive: 'Autosomal recessive',
  x_linked: 'X-linked',
  semidominant: 'Semidominant',
  mitochondrial: 'Mitochondrial',
  unknown: 'Unknown',
};

export interface GeneSuggestion {
  symbol: string;
  source: string;
  provenance: ValueProvenance;
}

export interface ConditionSuggestion {
  key: string;
  name: string;
  mondo?: string;
  inheritance: Inheritance;
  validityHint?: GeneDecision;
  validityLabel?: string;
  source: string;
  provenance: ValueProvenance;
}

export interface MondoSuggestion {
  mondo: string;
  conditionName: string;
  source: string;
  provenance: ValueProvenance;
}

export interface InheritanceSuggestion {
  inheritance: Inheritance;
  source: string;
  provenance: ValueProvenance;
  context?: string;
}

export function suggestGenesForCase(
  file: CaseFile,
  recentGenes: readonly string[] = [],
): GeneSuggestion[] {
  const out: GeneSuggestion[] = [];
  const seen = new Set<string>();
  const push = (symbol: string | null | undefined, source: string, provenance: ValueProvenance) => {
    const clean = symbol?.trim().toUpperCase();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push({ symbol: clean, source, provenance });
  };

  if (file.identity?.gene) {
    push(file.identity.gene, `Checked identity (${file.identity.checked_with})`, 'confirmed');
  }
  const parsed = recognizeVariantNotation(file.variant);
  if (parsed.gene) {
    push(parsed.gene, 'Entered variant notation', 'suggested');
  }
  for (const symbol of recentGenes) {
    push(symbol, 'Recent inputs (this browser)', 'suggested');
  }
  return out;
}

export function suggestConditionsFromReports(file: CaseFile): ConditionSuggestion[] {
  const out: ConditionSuggestion[] = [];
  const seen = new Set<string>();
  for (const record of file.records) {
    const cond = record.condition;
    if (!cond || !cond.name.trim()) continue;
    const mondo = cond.mondo?.trim() ? cond.mondo.trim().toUpperCase() : undefined;
    const key = `${cond.name.trim().toLowerCase()}|${mondo ?? ''}|${cond.inheritance}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const yearSuffix = record.year ? ` (${record.year})` : '';
    out.push({
      key,
      name: cond.name.trim(),
      mondo,
      inheritance: cond.inheritance,
      source: `Lab report: ${record.label}${yearSuffix}`,
      provenance: 'suggested',
    });
  }
  return out;
}

function conditionFromLink(
  endpoint: LookupEndpoint,
  title: string,
  link: GeneLink,
  source: string,
): ConditionSuggestion {
  const mondo = link.disease_id ?? undefined;
  return {
    key: `${endpoint}|${title.toLowerCase()}|${mondo ?? ''}|${link.inheritance}`,
    name: title,
    mondo,
    inheritance: link.inheritance,
    validityHint: link.suggested_decision ?? undefined,
    validityLabel: link.suggested_decision ? link.rating : undefined,
    source,
    provenance: 'retrieved',
  };
}

export function geneLookupSuggestions(
  endpoint: LookupEndpoint,
  response: Extract<LookupResponse, { ok: true }>,
): { conditions: ConditionSuggestion[]; inheritances: InheritanceSuggestion[] } {
  const conditions = new Map<string, ConditionSuggestion>();
  const inheritances: InheritanceSuggestion[] = [];
  const source = `${response.source} (${response.fetched_on})`;
  // PanelApp names a panel, not a disease, so only its inheritance is suggested.
  const isPanel = endpoint === 'panelapp-uk' || endpoint === 'panelapp-au';

  for (const { title, gene_link: link } of response.data) {
    if (!link) continue;
    const { inheritance } = link;
    if (isPanel) {
      if (inheritance !== 'unknown') inheritances.push({ inheritance, source, provenance: 'retrieved', context: title });
      continue;
    }
    const condition = conditionFromLink(endpoint, title, link, source);
    if (!conditions.has(condition.key)) conditions.set(condition.key, condition);
  }
  return { conditions: [...conditions.values()], inheritances };
}

export function collectMondoSuggestions(conditions: readonly ConditionSuggestion[]): MondoSuggestion[] {
  const out: MondoSuggestion[] = [];
  const seen = new Set<string>();
  for (const item of conditions) {
    if (!item.mondo) continue;
    const key = `${item.mondo}|${item.source}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ mondo: item.mondo, conditionName: item.name, source: item.source, provenance: item.provenance });
  }
  return out;
}

export function collectInheritanceSuggestions(
  conditions: readonly ConditionSuggestion[],
  extra: readonly InheritanceSuggestion[] = [],
): InheritanceSuggestion[] {
  const out: InheritanceSuggestion[] = [];
  const seen = new Set<string>();
  const add = (entry: InheritanceSuggestion) => {
    if (entry.inheritance === 'unknown') return;
    const key = `${entry.inheritance}|${entry.source}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  };
  for (const item of conditions) {
    if (item.inheritance !== 'unknown') {
      add({ inheritance: item.inheritance, source: item.source, provenance: item.provenance, context: item.name });
    }
  }
  for (const item of extra) add(item);
  return out;
}

export function filterSuggestions<T>(
  items: readonly T[],
  query: string,
  toSearchText: (item: T) => string,
): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...items];
  return items.filter((item) => {
    const haystack = toSearchText(item).toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
