//! What the service sends to the browser. `examples/lookup_types.rs` writes these
//! types as TypeScript, so both sides change together.

use classivar_core::variant::VariantIdentity;
use classivar_core::{Class, Condition, GeneDecision, Inheritance};
use classivar_sources::{Measure, PopulationCounts, Support};
use serde::Serialize;

/// A lookup that worked. An empty `data` means the source has no record.
#[derive(Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct LookupFound {
    #[cfg_attr(feature = "ts", ts(type = "true"))]
    pub ok: bool,
    pub source: String,
    /// UTC date, as `YYYY-MM-DD`.
    pub fetched_on: String,
    pub data: Vec<LookupItem>,
}

/// A lookup that failed. It never carries `data`, so it cannot be read as "nothing found".
#[derive(Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct LookupFailed {
    #[cfg_attr(feature = "ts", ts(type = "false"))]
    pub ok: bool,
    pub message: String,
}

/// One record of a source. `title` and `detail` are for reading; a program uses the other fields.
#[derive(Default, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(optional_fields))]
pub struct LookupItem {
    pub title: String,
    pub detail: String,
    /// The page of this record at its source.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    /// From the Allele Registry.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub identity: Option<VariantIdentity>,
    /// From ClinVar.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub submission: Option<Submission>,
    /// From the gene sources.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gene_link: Option<GeneLink>,
    /// From the variant annotation sources.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub measure: Option<Measure>,
    /// From gnomAD, with a count for each group.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub population: Option<PopulationCounts>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pmids: Option<Vec<u64>>,
}

/// What a gene source says about a gene and a disease, or a gene and a panel.
#[derive(Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GeneLink {
    /// A MONDO id, for example `MONDO:0100150`.
    pub disease_id: Option<String>,
    pub inheritance: Inheritance,
    /// The rating in the source's own words.
    pub rating: String,
    pub support: Support,
    /// Only ClinGen ratings suggest an answer. The curator decides.
    pub suggested_decision: Option<GeneDecision>,
}

/// One laboratory's submission to ClinVar.
#[derive(Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Submission {
    pub accession: String,
    pub submitter: String,
    pub last_evaluated: Option<String>,
    /// The class as ClinVar writes it.
    pub classification: String,
    /// One of the five classes, or null when the text is not one of them.
    pub class: Option<Class>,
    pub review_status: String,
    pub condition: Option<Condition>,
    pub stated_criteria: Option<String>,
    pub narrative: String,
    pub pubmed_ids: Vec<String>,
    pub variation_accession: String,
    pub variation_name: String,
    pub source_url: String,
}
