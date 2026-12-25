import type { Assessment, CaseFile, ClassMinPoints, VariantIdentity } from '../lib/types';
import { REAL_RYR1_CASE } from './realCase';

/** The class limits of the built-in rules, for tests that do not run the engine. */
export const BUILTIN_CLASS_MIN_POINTS: ClassMinPoints = { pathogenic: 10, likelyPathogenic: 6, vus: 0, likelyBenign: -6 };

export const EMPTY_ASSESSMENT: Assessment = {
  status: 'UNVERIFIED rules v0.17.0-draft',
  points: 0,
  classification: null,
  reasons: [],
  items: [],
  warnings: [],
  classMinPoints: BUILTIN_CLASS_MIN_POINTS,
};

export const EMPTY_CASE: CaseFile = {
  format: 2,
  app_version: '1.0.0',
  saved_on: '2026-12-21',
  rule_set: { id: 'acmg-amp-points', version: '0.17.0-draft' },
  variant: '',
  gene: '',
  gene_decision: 'not_decided',
  today: [],
  records: [],
  identity: null,
  condition: null,
};

export const BRCA1_IDENTITY: VariantIdentity = {
  allele_id: 'CA003404',
  grch38: 'NC_000017.11:g.43057065dup',
  grch37: 'NC_000017.10:g.41209082dup',
  mane_select: 'NM_007294.4:c.5266dup',
  coding: ['NM_007294.4:c.5266dup'],
  protein: 'NP_009225.1:p.Gln1756ProfsTer?',
  gene: 'BRCA1',
  clinvar_variation: 17677,
  dbsnp: 80357906,
  checked_with: 'ClinGen Allele Registry',
  checked_on: '2026-12-21',
};

export const ALT_RYR1_IDENTITY: VariantIdentity = {
  ...REAL_RYR1_CASE.identity!,
  allele_id: 'CA2335053349',
  clinvar_variation: null,
  checked_on: '2026-12-21',
  grch38: 'NC_000019.10:g.38500636C=',
  grch37: 'NC_000019.9:g.38991276C=',
  mane_select: 'NM_000540.3:c.7354C=',
  protein: 'NP_000531.2:p.Arg2452=',
};

