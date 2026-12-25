// Generated from the Rust types by crates/classivar-api/examples/lookup_types.rs. Do not edit.
import type { ClassKey, Condition, GeneDecision, Inheritance, VariantIdentity } from './engine';

/**
 * The prediction tools the sources report.
 */
export type Tool = "revel" | "alphamissense" | "spliceai" | "pangolin" | "cadd" | "popeve" | "eve" | "esm1v";

/**
 * What a finding measured.
 */
export type Measure = { "kind": "score", tool: Tool, value: number, } | { "kind": "frequency", value: number, } | { "kind": "absent" } | { "kind": "no_coverage" } | { "kind": "citations" };

/**
 * How often one group carries the allele.
 */
export type GroupCount = { 
/**
 * The source's own id, for example `afr` in gnomAD.
 */
id: string, 
/**
 * Copies of the allele that were seen.
 */
observed: number, 
/**
 * Alleles tested at the site (the allele number).
 */
tested: number, };

export type GroupHemizygotes = { 
/**
 * The source's own id, for example `afr` in gnomAD.
 */
id: string, count: number, };

/**
 * Hemizygotes: people with one copy of a chromosome, usually males, who carry the allele on it.
 */
export type HemizygoteCounts = { 
/**
 * None when the source gave no count. That is not the same as 0.
 */
total: number | null, 
/**
 * The groups with at least one such person. Empty when the source left out a group's count.
 */
groups: Array<GroupHemizygotes>, };

/**
 * One allele in a population dataset, group by group.
 */
export type PopulationCounts = { groups: Array<GroupCount>, 
/**
 * The highest filtering allele frequency (FAF95) of any group. None when the source gives none.
 */
filtering_frequency: number | null, 
/**
 * The group with that frequency, as the source names it.
 */
filtering_group: string | null, 
/**
 * Quality warnings of the source, in its own words. Empty when the record passed.
 */
quality_warnings: Array<string>, 
/**
 * People who carry the allele on their only X or Y chromosome. None where people
 * normally have two copies: on the other chromosomes and in the two regions X and Y share.
 */
hemizygotes: HemizygoteCounts | null, };

/**
 * How well a source says the gene-disease link is supported.
 */
export type Support = "high" | "some" | "low" | "unknown";

/**
 * What a gene source says about a gene and a disease, or a gene and a panel.
 */
export type GeneLink = { 
/**
 * A MONDO id, for example `MONDO:0100150`.
 */
disease_id: string | null, inheritance: Inheritance, 
/**
 * The rating in the source's own words.
 */
rating: string, support: Support, 
/**
 * Only ClinGen ratings suggest an answer. The curator decides.
 */
suggested_decision: GeneDecision | null, };

/**
 * One laboratory's submission to ClinVar.
 */
export type Submission = { accession: string, submitter: string, last_evaluated: string | null, 
/**
 * The class as ClinVar writes it.
 */
classification: string, 
/**
 * One of the five classes, or null when the text is not one of them.
 */
class: ClassKey | null, review_status: string, condition: Condition | null, stated_criteria: string | null, narrative: string, pubmed_ids: Array<string>, variation_accession: string, variation_name: string, source_url: string, };

/**
 * One record of a source. `title` and `detail` are for reading; a program uses the other fields.
 */
export type LookupItem = { title: string, detail: string, 
/**
 * The page of this record at its source.
 */
url?: string, 
/**
 * From the Allele Registry.
 */
identity?: VariantIdentity, 
/**
 * From ClinVar.
 */
submission?: Submission, 
/**
 * From the gene sources.
 */
gene_link?: GeneLink, 
/**
 * From the variant annotation sources.
 */
measure?: Measure, 
/**
 * From gnomAD, with a count for each group.
 */
population?: PopulationCounts, pmids?: Array<number>, };

/**
 * A lookup that worked. An empty `data` means the source has no record.
 */
export type LookupFound = { ok: true, source: string, 
/**
 * UTC date, as `YYYY-MM-DD`.
 */
fetched_on: string, data: Array<LookupItem>, };

/**
 * A lookup that failed. It never carries `data`, so it cannot be read as "nothing found".
 */
export type LookupFailed = { ok: false, message: string, };

