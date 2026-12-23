import type { ClinVarSubmissionItem } from '../lib/types';

/**
 * Real published BRCA1 VCV000017677 ClinVar submissions mirroring
 * crates/classivar-sources/tests/fixtures/clinvar-vcv000017677.xml.
 * Test fixture ONLY.
 */
export const BRCA1_VCV17677_SUBMISSIONS: ClinVarSubmissionItem[] = [
  {
    accession: 'SCV000212010',
    submitter: 'Institute of Human Genetics, Medical University Innsbruck',
    last_evaluated: '2015-02-11',
    classification: 'Pathogenic',
    class: 'pathogenic',
    review_status: 'no assertion criteria provided',
    condition: {
      name: 'Breast-ovarian cancer, familial, susceptibility to, 1',
      inheritance: 'unknown',
    },
    stated_criteria: null,
    narrative: 'BRCA-mutation spectrum Western Austria',
    pubmed_ids: [],
    variation_accession: 'VCV000017677',
    variation_name: 'NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)',
    source_url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
  },
  {
    accession: 'SCV000271320',
    submitter: 'Laboratory for Molecular Medicine, Mass General Brigham Personalized Medicine',
    last_evaluated: '2022-11-23',
    classification: 'Pathogenic',
    class: 'pathogenic',
    review_status: 'criteria provided, single submitter',
    condition: {
      name: 'Hereditary breast ovarian cancer syndrome',
      inheritance: 'unknown',
    },
    stated_criteria: 'PS4, PVS1',
    narrative:
      'The p.Gln1756ProfsX74 variant in BRCA1 is a founder variant in the Ashkenazi Jewish population. ACMG/AMP Criteria applied: PS4, PVS1.',
    pubmed_ids: ['22185575', '9042909'],
    variation_accession: 'VCV000017677',
    variation_name: 'NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)',
    source_url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
  },
  {
    accession: 'SCV007449512',
    submitter: "Institute for Genomic Medicine (IGM) Clinical Laboratory, Nationwide Children's Hospital",
    last_evaluated: '2024-04-25',
    classification: 'Pathogenic',
    class: 'pathogenic',
    review_status: 'criteria provided, single submitter',
    condition: {
      name: 'Hereditary cancer-predisposing syndrome',
      mondo: 'MONDO:0015356',
      inheritance: 'unknown',
    },
    stated_criteria: 'PVS1_Strong, PS3, PS4',
    narrative:
      'Predicted loss of function (ACMG/AMP: PVS1_Strong). Well-established functional studies (ACMG/AMP: PS3).',
    pubmed_ids: ['18431737', '20104584', '14729053', '23867111', '9042909', '22185575', '22430266'],
    variation_accession: 'VCV000017677',
    variation_name: 'NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)',
    source_url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
  },
  {
    accession: 'SCV000086949',
    submitter: 'GeneReviews',
    last_evaluated: null,
    classification: 'not provided',
    class: null,
    review_status: 'no classification provided',
    condition: {
      name: 'Hereditary breast ovarian cancer syndrome',
      inheritance: 'unknown',
    },
    stated_criteria: null,
    narrative: 'Founder variant in Ashkenazi Jews; accounts for 26% of pathogenic variants in this population',
    pubmed_ids: ['11466700', '11896095', '12402332', '17591843', '30152102'],
    variation_accession: 'VCV000017677',
    variation_name: 'NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)',
    source_url: 'https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/',
  },
];
