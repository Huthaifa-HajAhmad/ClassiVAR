import { MAX_PUBMED_ID_CHARS } from '../generated/engine';
import { compareConditions } from './caseHelpers';
import type { Submission, Condition, Inheritance } from './types';


export type ClinVarClassFilter = 'all' | 'classified' | 'pathogenic' | 'vus' | 'benign' | 'unclassified';
export type ClinVarConditionFilter = 'all' | 'same' | 'different' | 'unknown';
export type ClinVarStatusFilter = 'all' | 'importable' | 'already_imported' | 'unclassified';

export interface ClinVarFilterOptions {
  search: string;
  classFilter: ClinVarClassFilter;
  conditionFilter: ClinVarConditionFilter;
  statusFilter: ClinVarStatusFilter;
  caseCondition: Condition | null | undefined;
  existingAccessions: ReadonlySet<string>;
}

export function isValidPubmedId(id: string): boolean {
  return (
    id.length > 0 &&
    id.length <= MAX_PUBMED_ID_CHARS &&
    !id.startsWith('0') &&
    /^\d+$/.test(id)
  );
}

function matchesSearch(sub: Submission, needle: string): boolean {
  if (!needle) return true;
  const texts = [
    sub.submitter,
    sub.accession,
    sub.classification,
    sub.review_status,
    sub.condition?.name ?? '',
    sub.condition?.mondo ?? '',
    sub.stated_criteria ?? '',
    sub.narrative,
  ];
  return texts.join(' ').toLowerCase().includes(needle);
}

function matchesClass(sub: Submission, filter: ClinVarClassFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'classified':
      return sub.class !== null;
    case 'unclassified':
      return sub.class === null;
    case 'pathogenic':
      return sub.class === 'pathogenic' || sub.class === 'likely_pathogenic';
    case 'vus':
      return sub.class === 'vus';
    case 'benign':
      return sub.class === 'benign' || sub.class === 'likely_benign';
  }
}

function matchesStatus(sub: Submission, filter: ClinVarStatusFilter, alreadyImported: boolean): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'already_imported':
      return alreadyImported;
    case 'unclassified':
      return sub.class === null;
    case 'importable':
      return !alreadyImported && sub.class !== null;
  }
}

export function filterClinVarSubmissions(
  submissions: Submission[],
  options: ClinVarFilterOptions,
): Submission[] {
  const { classFilter, conditionFilter, statusFilter, caseCondition, existingAccessions } = options;
  const needle = options.search.trim().toLowerCase();
  return submissions.filter(
    (sub) =>
      matchesSearch(sub, needle) &&
      matchesClass(sub, classFilter) &&
      (conditionFilter === 'all' || compareConditions(caseCondition, sub.condition) === conditionFilter) &&
      matchesStatus(sub, statusFilter, existingAccessions.has(sub.accession)),
  );
}

export function pubmedUrl(pmid: string): string | null {
  const clean = pmid.trim();
  return isValidPubmedId(clean) ? `https://pubmed.ncbi.nlm.nih.gov/${clean}/` : null;
}

export function clinvarAccessionUrl(accession: string): string | null {
  const clean = accession.trim();
  return /^SCV\d+$/i.test(clean)
    ? `https://www.ncbi.nlm.nih.gov/clinvar/?term=${encodeURIComponent(clean)}`
    : null;
}

export function clinvarSubmissionUrl(sub: Submission): string | null {
  if (sub.source_url && /^https:\/\/www\.ncbi\.nlm\.nih\.gov\/clinvar\//i.test(sub.source_url)) {
    return sub.source_url;
  }
  return clinvarAccessionUrl(sub.accession);
}

const INHERITANCE_LABELS: Record<Inheritance, string> = {
  autosomal_dominant: 'Autosomal dominant',
  autosomal_recessive: 'Autosomal recessive',
  x_linked: 'X-linked',
  semidominant: 'Semidominant',
  mitochondrial: 'Mitochondrial',
  unknown: 'Unknown',
};

export function formatInheritanceLabel(inheritance: Inheritance | null | undefined): string {
  return INHERITANCE_LABELS[inheritance ?? 'unknown'] ?? 'Unknown';
}
