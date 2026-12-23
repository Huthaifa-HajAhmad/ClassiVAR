import { MAX_PUBMED_ID_CHARS } from '../generated/engine';
import { compareConditions } from './caseHelpers';
import type { ClinVarSubmissionItem, Condition, Inheritance } from './types';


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

export function filterClinVarSubmissions(
  submissions: ClinVarSubmissionItem[],
  options: ClinVarFilterOptions,
): ClinVarSubmissionItem[] {
  const needle = options.search.trim().toLowerCase();
  return submissions.filter((sub) => {
    if (needle) {
      const hay = [
        sub.submitter,
        sub.accession,
        sub.classification,
        sub.review_status,
        sub.condition?.name ?? '',
        sub.condition?.mondo ?? '',
        sub.stated_criteria ?? '',
        sub.narrative,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }

    if (options.classFilter === 'classified' && sub.class === null) return false;
    if (options.classFilter === 'unclassified' && sub.class !== null) return false;
    if (
      options.classFilter === 'pathogenic' &&
      sub.class !== 'pathogenic' &&
      sub.class !== 'likely_pathogenic'
    ) {
      return false;
    }
    if (options.classFilter === 'vus' && sub.class !== 'vus') return false;
    if (
      options.classFilter === 'benign' &&
      sub.class !== 'benign' &&
      sub.class !== 'likely_benign'
    ) {
      return false;
    }

    if (options.conditionFilter !== 'all') {
      const match = compareConditions(options.caseCondition, sub.condition);
      if (match !== options.conditionFilter) return false;
    }

    if (options.statusFilter !== 'all') {
      const already = options.existingAccessions.has(sub.accession);
      if (options.statusFilter === 'already_imported' && !already) return false;
      if (options.statusFilter === 'unclassified' && sub.class !== null) return false;
      if (options.statusFilter === 'importable' && (already || sub.class === null)) return false;
    }

    return true;
  });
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

export function clinvarSubmissionUrl(sub: ClinVarSubmissionItem): string | null {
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
