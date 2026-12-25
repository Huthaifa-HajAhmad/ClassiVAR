import type { GroupCount, LookupItem, Measure, PopulationCounts } from '../generated/lookup';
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

function isPopulation({ groups, filtering_frequency, filtering_group, quality_warnings }: PopulationCounts): boolean {
  return (
    Array.isArray(groups) &&
    groups.every(isGroup) &&
    new Set(groups.map(({ id }) => id)).size === groups.length &&
    (filtering_frequency === null || isShare(filtering_frequency)) &&
    (filtering_group === null || isName(filtering_group)) &&
    Array.isArray(quality_warnings) &&
    quality_warnings.every((warning) => typeof warning === 'string')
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
