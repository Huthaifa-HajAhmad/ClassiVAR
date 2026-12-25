import type { GroupCount, GroupHemizygotes, HemizygoteCounts, LookupItem, Measure, PopulationCounts } from '../generated/lookup';
import type { LookupEndpoint } from './types';

/** The typed field that every record of a source carries. */
const FIELD_OF_SOURCE: Record<LookupEndpoint, keyof LookupItem> = {
  registry: 'identity',
  clinvar: 'submission',
  clingen: 'gene_link',
  g2p: 'gene_link',
  'panelapp-uk': 'gene_link',
  'panelapp-au': 'gene_link',
  cspec: 'url',
  gnomad: 'measure',
  protvar: 'measure',
  vep: 'measure',
};

function isMeasure(measure: Measure): boolean {
  return !('value' in measure) || Number.isFinite(measure.value);
}

function isGroup(group: GroupCount | null): boolean {
  return (
    group !== null &&
    isName(group.id) &&
    Number.isSafeInteger(group.observed) &&
    Number.isSafeInteger(group.tested) &&
    group.observed >= 0 &&
    group.observed <= group.tested
  );
}

/** A comparison alone would accept a text such as "0.1", which JavaScript turns into a number. */
function isShare(value: unknown): boolean {
  return typeof value === 'number' && value >= 0 && value <= 1;
}

function isName(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

function isCount(value: unknown): boolean {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

/** Null where people have two copies of the chromosome. An older service sends nothing, which is refused. */
function isHemizygotes(counts: HemizygoteCounts | null | undefined): boolean {
  if (counts === null) return true;
  if (!counts || !Array.isArray(counts.groups)) return false;
  const { total, groups } = counts;
  const isGroupCount = (group: GroupHemizygotes | null) =>
    isName(group?.id) && isCount(group?.count) && (total === null || Number(group?.count) <= total);
  return (
    (total === null || isCount(total)) &&
    groups.every(isGroupCount) &&
    new Set(groups.map(({ id }) => id)).size === groups.length
  );
}

function isPopulation({
  groups,
  filtering_frequency,
  filtering_group,
  quality_warnings,
  hemizygotes,
}: PopulationCounts): boolean {
  return (
    Array.isArray(groups) &&
    groups.every(isGroup) &&
    new Set(groups.map(({ id }) => id)).size === groups.length &&
    (filtering_frequency === null || isShare(filtering_frequency)) &&
    (filtering_group === null || isName(filtering_group)) &&
    Array.isArray(quality_warnings) &&
    quality_warnings.every((warning) => typeof warning === 'string') &&
    isHemizygotes(hemizygotes)
  );
}

function hasReadableValues({ measure, population, pmids }: LookupItem): boolean {
  return (
    (!measure || (isMeasure(measure) && Array.isArray(pmids))) && (!population || isPopulation(population))
  );
}

/**
 * Checked once, where the answer arrives. A page and a service from different versions
 * must fail here; otherwise a record without its values would look like "nothing found".
 */
export function isLookupItems(endpoint: LookupEndpoint, data: unknown): data is LookupItem[] {
  const field = FIELD_OF_SOURCE[endpoint];
  const isItem = (item: LookupItem | null) =>
    typeof item?.title === 'string' &&
    typeof item.detail === 'string' &&
    Boolean(item[field]) &&
    hasReadableValues(item) &&
    (!item.url || item.url.startsWith('https://'));
  return Array.isArray(data) && data.every(isItem);
}
