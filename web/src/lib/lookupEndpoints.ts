import type { LookupEndpoint } from './types';

/** The sources that are asked by gene symbol. */
export const GENE_ENDPOINTS: readonly LookupEndpoint[] = ['clingen', 'g2p', 'panelapp-uk', 'panelapp-au', 'cspec'];

/** The sources that are asked by a GRCh38 single-letter change, in the order their findings are shown. */
export const SUBSTITUTION_ENDPOINTS: readonly LookupEndpoint[] = ['gnomad', 'protvar', 'vep'];
