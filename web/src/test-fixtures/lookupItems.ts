import type { GeneLink, LookupItem, Tool } from '../generated/lookup';
import type { Inheritance } from '../lib/types';

/** Items as the lookup service sends them. Test fixtures ONLY. */

function geneItem(title: string, link: Omit<GeneLink, 'disease_id'> & { disease_id?: string | null }): LookupItem {
  return { title, detail: `${link.rating} · ${link.inheritance}`, gene_link: { disease_id: null, ...link } };
}

export function clingenItem(title: string, diseaseId: string | null, inheritance: Inheritance): LookupItem {
  return geneItem(title, {
    disease_id: diseaseId,
    inheritance,
    rating: 'Definitive',
    support: 'high',
    suggested_decision: 'established',
  });
}

export function g2pItem(title: string, inheritance: Inheritance): LookupItem {
  return geneItem(title, { inheritance, rating: 'strong', support: 'high', suggested_decision: null });
}

export function panelItem(title: string, inheritance: Inheritance): LookupItem {
  return geneItem(title, { inheritance, rating: 'green (high)', support: 'high', suggested_decision: null });
}

export function scoreItem(title: string, tool: Tool, value: number, detail = `score ${value}`): LookupItem {
  return { title, detail, measure: { kind: 'score', tool, value }, pmids: [] };
}

export function frequencyItem(title: string, value: number, detail = `AF ${value}`): LookupItem {
  return { title, detail, measure: { kind: 'frequency', value }, pmids: [] };
}
