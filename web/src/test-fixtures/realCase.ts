import type { CaseFile, Criterion } from '../lib/types';

/**
 * Real published RYR1 case for automated tests ONLY (never loaded as a demo in the app).
 * Source: crates/classivar/src/view/real_case.rs
 * - Variant: NM_000540.3(RYR1):c.7354C>T (CA024770, ClinVar 65979)
 * - Malignant Hyperthermia Susceptibility VCEP (2023), Likely Pathogenic, MONDO:0007783
 * - Congenital Myopathies VCEP (2026), Pathogenic, MONDO:0100150
 */
export const REAL_RYR1_CASE: CaseFile = {
  format: 2,
  app_version: '1.0.0',
  saved_on: '2026-12-14',
  rule_set: { id: 'acmg-amp-points', version: '0.15.1-draft' },
  variant: 'NM_000540.3(RYR1):c.7354C>T',
  gene: 'RYR1',
  gene_decision: 'established',
  identity: {
    allele_id: 'CA024770',
    grch38: 'NC_000019.10:g.38500636C>T',
    grch37: 'NC_000019.9:g.38991276C>T',
    mane_select: 'NM_000540.3:c.7354C>T',
    coding: [],
    protein: 'NP_000531.2:p.Arg2452Trp',
    gene: 'RYR1',
    clinvar_variation: 65979,
    dbsnp: 118192124,
    checked_with: 'ClinGen Allele Registry',
    checked_on: '2026-12-14',
  },
  condition: {
    name: 'RYR1-related myopathy',
    mondo: 'MONDO:0100150',
    inheritance: 'unknown',
  },
  today: [
    { code: 'PP3', strength: 'supporting' },
    { code: 'PS3', strength: 'moderate' },
    { code: 'PM2', strength: 'supporting' },
    { code: 'PS4', strength: 'strong' },
    { code: 'PP1', strength: 'strong' },
  ],
  records: [
    {
      label: 'ClinGen Malignant Hyperthermia Susceptibility VCEP',
      year: 2023,
      class: 'likely_pathogenic',
      condition: {
        name: 'malignant hyperthermia, susceptibility to, 1',
        mondo: 'MONDO:0007783',
        inheritance: 'unknown',
      },
      criteria: [
        { code: 'PP1', strength: 'moderate' },
        { code: 'PM1', strength: 'moderate' },
        { code: 'PS4', strength: 'moderate' },
        { code: 'PS3', strength: 'moderate' },
      ],
    },
    {
      label: 'ClinGen Congenital Myopathies VCEP',
      year: 2026,
      class: 'pathogenic',
      condition: {
        name: 'RYR1-related myopathy',
        mondo: 'MONDO:0100150',
        inheritance: 'unknown',
      },
      criteria: [
        { code: 'PP3', strength: 'supporting' },
        { code: 'PS3', strength: 'moderate' },
        { code: 'PM2', strength: 'supporting' },
        { code: 'PS4', strength: 'strong' },
        { code: 'PP1', strength: 'strong' },
      ],
    },
  ],
  review: {
    decisions: {},
    observations: [
      {
        source: 'ClinGen Congenital Myopathies VCEP',
        finding: 'Classified Pathogenic for RYR1-related myopathy (MONDO:0100150).',
        reason: 'Published expert-panel review',
        origin: 'documented',
        verified: true,
        codes: ['PP1', 'PM2', 'PP3', 'PS3', 'PS4'],
        report: 1,
      },
    ],
    facts: {},
  },
};

export const SAMPLE_CRITERIA: Criterion[] = [
  {
    code: 'PVS1',
    title: 'Null variant in a loss-of-function gene',
    description: 'Null variant in a gene where loss of function is a known mechanism of disease.',
    strengths: ['supporting', 'moderate', 'strong', 'very_strong'],
    defaultStrength: 'very_strong',
    discouraged: false,
    guides: [
      { id: 'nmd_predicted', label: 'Predicted to undergo NMD', strength: 'very_strong' },
      { id: 'skipping_inframe_gt10', label: 'In-frame skipping >10% of protein', strength: 'strong' },
      { id: 'skipping_inframe_lt10', label: 'In-frame skipping <=10% of protein', strength: 'moderate' },
    ],
    geneLevels: [
      { id: 'lof_established', label: 'Loss of function is an established disease mechanism' },
      { id: 'lof_haploinsufficient_lower', label: 'Limited evidence (lower one level)' },
    ],
  },
  {
    code: 'BA1',
    title: 'Allele frequency above 5%',
    description: 'Stand-alone benign allele frequency.',
    strengths: ['stand_alone'],
    defaultStrength: 'stand_alone',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'BS1',
    title: 'More frequent than expected',
    description: 'Allele frequency greater than expected for disorder.',
    strengths: ['supporting', 'moderate', 'strong'],
    defaultStrength: 'strong',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'PM2',
    title: 'Absent or extremely rare',
    description: 'Absent from controls in population databases.',
    strengths: ['supporting'],
    defaultStrength: 'supporting',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'PS3',
    title: 'Well-established functional studies show damage',
    description: 'Functional studies supportive of a damaging effect.',
    strengths: ['supporting', 'moderate', 'strong', 'very_strong'],
    defaultStrength: 'strong',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'PS4',
    title: 'Prevalence in affected individuals increased',
    description: 'Prevalence in affected significantly increased compared with controls.',
    strengths: ['supporting', 'moderate', 'strong', 'very_strong'],
    defaultStrength: 'strong',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'PP1',
    title: 'Co-segregation with disease',
    description: 'Co-segregation with disease in multiple affected family members.',
    strengths: ['supporting', 'moderate', 'strong'],
    defaultStrength: 'supporting',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'PP3',
    title: 'Predictions support damaging effect',
    description: 'Computational evidence supports a deleterious effect.',
    strengths: ['supporting', 'moderate', 'strong'],
    defaultStrength: 'supporting',
    discouraged: false,
    guides: [],
    geneLevels: [],
  },
  {
    code: 'PP5',
    title: 'Reputable source reports pathogenic',
    description: 'Discouraged criterion; listed but not counted in new assessments.',
    strengths: ['supporting'],
    defaultStrength: 'supporting',
    discouraged: true,
    guides: [],
    geneLevels: [],
  },
];
