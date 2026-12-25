type SourceCategory =
  | 'population'
  | 'consequence'
  | 'prediction'
  | 'gene_validity'
  | 'specifications'
  | 'publications';

type CoverageStatus = 'available' | 'partial' | 'not_integrated';

export interface SourceCoverageEntry {
  id: string;
  category: SourceCategory;
  categoryLabel: string;
  name: string;
  status: CoverageStatus;
  summary: string;
  limitations: string;
}

/**
 * Honest inventory of public evidence sources wired in classivar-sources / classivar-api
 * versus unsupported or licence-/API-constrained sources.
 */
export const SOURCE_COVERAGE: readonly SourceCoverageEntry[] = [
  {
    id: 'gnomad-v4',
    category: 'population',
    categoryLabel: 'Population',
    name: 'gnomAD v4.1 (exomes & genomes via GraphQL)',
    status: 'available',
    summary: 'Live GRCh38 lookup returning AC, AN, AF, homozygote counts, hemizygote counts on X and Y, FAF95 popmax, or explicit absence.',
    limitations: 'Single-base changes, and insertions, deletions and duplications of at most 49 bases. Combined changes (delins) and larger variants need an external check. The two regions that X and Y share are listed under X only. Verify site coverage before applying PM2.',
  },
  {
    id: 'all-of-us',
    category: 'population',
    categoryLabel: 'Population',
    name: 'All of Us Research Program Data Browser',
    status: 'not_integrated',
    summary: 'Linked externally as a public population reference.',
    limitations: 'No stable, documented public REST API is available for automated allele-frequency lookup (Researcher Workbench requires account approval).',
  },
  {
    id: 'protvar',
    category: 'prediction',
    categoryLabel: 'Predictions',
    name: 'EMBL-EBI ProtVar (AlphaMissense, CADD, popEVE / EVE / ESM-1v)',
    status: 'available',
    summary: 'Canonical UniProt isoform missense predictions and protein context for GRCh38 SNVs.',
    limitations: 'GRCh38 SNVs only; review canonical transcript alignment when multiple isoforms exist.',
  },
  {
    id: 'gnomad-predictors',
    category: 'prediction',
    categoryLabel: 'Predictions',
    name: 'REVEL, SpliceAI & Pangolin (via gnomAD v4.1)',
    status: 'partial',
    summary: 'Returned alongside gnomAD v4.1 exome/genome records when present for the variant.',
    limitations: 'Not available when a variant is absent from gnomAD v4.1. Commercial redistribution terms require review.',
  },
  {
    id: 'dbnsfp',
    category: 'prediction',
    categoryLabel: 'Predictions',
    name: 'dbNSFP (query.dbnsfp.org)',
    status: 'not_integrated',
    summary: 'Linked externally via direct /variant/ URL for manual curator review.',
    limitations: 'Free for public interactive variant research with shareable URLs; bulk data extraction and systematic crawling are prohibited. Platform integration or dataset download requires compliance with dbnsfp.org/license (CC BY-NC-ND 4.0 / Genos Bioinformatics LLC).',
  },
  {
    id: 'mane-vep',
    category: 'consequence',
    categoryLabel: 'Consequence & MANE',
    name: 'MANE Select, REVEL, SpliceAI & PubMed (Allele Registry & Ensembl VEP)',
    status: 'partial',
    summary: 'Allele Registry returns MANE Select transcript; Ensembl VEP returns REVEL, SpliceAI delta scores and dbSNP PubMed links.',
    limitations: 'Single-base changes, and insertions, deletions and duplications of at most 49 bases, on GRCh38. Combined changes (delins) and larger variants need an external check. REVEL covers single-base changes only.',
  },
  {
    id: 'gene-validity',
    category: 'gene_validity',
    categoryLabel: 'Gene validity',
    name: 'ClinGen Validity, G2P, PanelApp England & Australia',
    status: 'available',
    summary: 'Queried by gene symbol; rates gene–disease validity, never the specific variant.',
    limitations: 'Curator must still decide whether the gene–condition relationship is established.',
  },
  {
    id: 'cspec',
    category: 'specifications',
    categoryLabel: 'Specifications',
    name: 'ClinGen CSPEC',
    status: 'available',
    summary: 'Lists VCEP specification titles, versions, and source links by gene symbol.',
    limitations: 'Links only; gene-specific VCEP rule tables are not imported or scored automatically.',
  },
  {
    id: 'clinvar-pubmed',
    category: 'publications',
    categoryLabel: 'Publications & reports',
    name: 'ClinVar submissions & PubMed citation links',
    status: 'partial',
    summary: 'Structured ClinVar SCV records with narratives, stated criteria text, and PubMed ID links (also from VEP).',
    limitations: 'Full PubMed literature search/abstracts are not wired; high-rate NCBI E-utilities requires an NCBI_API_KEY (not configured).',
  },
];
