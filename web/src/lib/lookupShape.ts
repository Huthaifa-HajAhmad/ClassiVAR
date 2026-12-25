import type { LookupItem, Measure } from '../generated/lookup';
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
    (!item.measure || (isMeasure(item.measure) && Array.isArray(item.pmids))) &&
    (!item.url || item.url.startsWith('https://'));
  return Array.isArray(data) && data.every(isItem);
}
