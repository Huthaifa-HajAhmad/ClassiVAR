import type {
  CaseFile,
  GeneDecision,
  Inheritance,
  LookupEndpoint,
  LookupResponse,
} from './types';
import { recognizeVariantNotation } from './variantNotation';

export { buildOfAccession, recognizeVariantNotation } from './variantNotation';
export type { NotationKind, RecognizedNotation } from './variantNotation';

export type ValueProvenance = 'entered' | 'retrieved' | 'suggested' | 'confirmed';

export const PROVENANCE_LABELS: Record<ValueProvenance, string> = {
  entered: 'Entered',
  retrieved: 'Retrieved',
  suggested: 'Suggested',
  confirmed: 'Confirmed',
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

const MONDO_RE = /\b(MONDO:\d{7})\b/i;

export function parseInheritanceText(text: string): Inheritance {
  const lower = text.toLowerCase();
  if (/\b(?:semidominant|semi-dominant)\b/.test(lower) || /both\s+monoallelic\s+and\s+biallelic/.test(lower)) {
    return 'semidominant';
  }
  if (/\b(?:x-linked|x linked|xl|hemizygous)\b/.test(lower)) return 'x_linked';
  if (/\b(?:mitochondrial|mt)\b/.test(lower)) return 'mitochondrial';
  const hasAd = /\b(?:ad|autosomal dominant|monoallelic)\b/.test(lower);
  const hasAr = /\b(?:ar|autosomal recessive|biallelic)\b/.test(lower);
  if (hasAd && hasAr) return 'semidominant';
  if (hasAd) return 'autosomal_dominant';
  if (hasAr) return 'autosomal_recessive';
  return 'unknown';
}

function parseValidityHint(detail: string): { hint?: GeneDecision; label?: string } {
  const match = detail.match(
    /\b(Definitive|Strong|Moderate|Limited|Disputed|Refuted|No Known Disease Relationship)\b/i,
  );
  if (!match) return {};
  const rating = match[1];
  const lower = rating.toLowerCase();
  if (lower === 'definitive' || lower === 'strong' || lower === 'moderate') {
    return { hint: 'established', label: rating };
  }
  return { hint: 'not_established', label: rating };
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

export function parseGeneLookupSuggestions(
  endpoint: LookupEndpoint,
  response: Extract<LookupResponse, { ok: true }>,
): { conditions: ConditionSuggestion[]; inheritances: InheritanceSuggestion[] } {
  const conditions: ConditionSuggestion[] = [];
  const inheritances: InheritanceSuggestion[] = [];
  const seenCond = new Set<string>();

  for (const item of response.data) {
    const title = item.title.trim();
    const detail = item.detail.trim();
    const structuredMondo = item.disease_id?.trim().match(MONDO_RE);
    const mondoMatch = structuredMondo ?? detail.match(MONDO_RE) ?? title.match(MONDO_RE);
    const mondo = mondoMatch ? mondoMatch[1].toUpperCase() : undefined;
    const inheritance = parseInheritanceText(detail);
    const source = `${response.source} (${response.fetched_on})`;

    if (endpoint === 'clingen' || endpoint === 'g2p') {
      if (!title) continue;
      const key = `${endpoint}|${title.toLowerCase()}|${mondo ?? ''}|${inheritance}`;
      if (seenCond.has(key)) continue;
      seenCond.add(key);
      const validity = endpoint === 'clingen' ? parseValidityHint(detail) : {};
      conditions.push({
        key,
        name: title,
        mondo,
        inheritance,
        validityHint: validity.hint,
        validityLabel: validity.label,
        source,
        provenance: 'retrieved',
      });
    } else if ((endpoint === 'panelapp-uk' || endpoint === 'panelapp-au') && inheritance !== 'unknown') {
      inheritances.push({ inheritance, source, provenance: 'retrieved', context: title || undefined });
    }
  }
  return { conditions, inheritances };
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
