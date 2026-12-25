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
    typeof group?.id === 'string' &&
    Number.isSafeInteger(group.observed) &&
    Number.isSafeInteger(group.tested) &&
    group.observed >= 0 &&
    group.observed <= group.tested
  );
}

function isPopulation({ groups, filtering_frequency, quality_warnings }: PopulationCounts): boolean {
  return (
    Array.isArray(groups) &&
    groups.every(isGroup) &&
    (filtering_frequency === null || (filtering_frequency >= 0 && filtering_frequency <= 1)) &&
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
