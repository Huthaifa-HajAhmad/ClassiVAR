//! Reads one Ensembl VEP answer for one change and turns it into findings.
//!
//! The answer is checked against the request first (`site.rs`): the build, the place
//! and the bases must all match. Only then are its numbers used.

use serde::Deserialize;

use super::Finding;
use super::site::{allele, check_site, is_dbsnp_record_of};
use crate::place::Located;
use crate::{Measure, SourceError, Tool};

/// Most PubMed ids written out. The rest are counted.
const MAX_PUBMED_IDS_WRITTEN: usize = 10;
/// Most dbSNP records of one site that are read. A site usually has one.
const MAX_RSIDS: usize = 3;

#[derive(Deserialize)]
struct RawError {
    error: String,
}

/// One answer for one change. Ensembl names the fields this module reads; the rest are ignored.
#[derive(Deserialize)]
pub(super) struct RawSite {
    pub assembly_name: String,
    pub seq_region_name: String,
    pub start: u64,
    pub end: u64,
    /// The removed and the added bases, with a slash between: `G/A`, or `-/G` for an insertion.
    pub allele_string: String,
    #[serde(default)]
    pub colocated_variants: Vec<RawColocated>,
    #[serde(default)]
    transcript_consequences: Vec<RawTranscript>,
}

/// A known record at the same place: a dbSNP id (`rs…`), a COSMIC or HGMD entry, and so on.
#[derive(Deserialize)]
pub(super) struct RawColocated {
    pub id: String,
    pub start: Option<u64>,
    pub end: Option<u64>,
    pub allele_string: Option<String>,
    /// 1 when the bases are written for the forward strand, as everything else here.
    pub strand: Option<i8>,
    #[serde(default)]
    pubmed: Vec<u64>,
}

#[derive(Deserialize)]
struct RawSpliceAi {
    #[serde(rename = "DS_AG")]
    ds_ag: Option<f64>,
    #[serde(rename = "DS_AL")]
    ds_al: Option<f64>,
    #[serde(rename = "DS_DG")]
    ds_dg: Option<f64>,
    #[serde(rename = "DS_DL")]
    ds_dl: Option<f64>,
}

/// One transcript's effect on the variant, for one alternate allele.
#[derive(Deserialize)]
struct RawTranscript {
    transcript_id: String,
    variant_allele: Option<String>,
    gene_symbol: Option<String>,
    mane_select: Option<String>,
    canonical: Option<u8>,
    amino_acids: Option<String>,
    protein_start: Option<u64>,
    revel: Option<f64>,
    spliceai: Option<RawSpliceAi>,
}

pub(crate) fn read_reply(status: u16, body: &str, asked: &Located) -> Result<Vec<Finding>, SourceError> {
    match status {
        200 => {
            let sites: Vec<RawSite> = serde_json::from_str(body)
                .map_err(|error| SourceError::Unexpected(format!("not a variant answer ({error})")))?;
            let [site] = <[RawSite; 1]>::try_from(sites)
                .map_err(|sites| SourceError::Unexpected(format!("{} answers for one change", sites.len())))?;
            check_site(&site, asked)?;
            findings(&site, asked)
        }
        400 => Err(SourceError::Refused(refusal(body))),
        other => Err(SourceError::Status(other)),
    }
}

/// The service's own reason when it sends one, in its own words.
fn refusal(body: &str) -> String {
    serde_json::from_str::<RawError>(body)
        .map(|raw| raw.error)
        .unwrap_or_else(|_| "it refused the request without a reason".to_string())
}

fn findings(site: &RawSite, asked: &Located) -> Result<Vec<Finding>, SourceError> {
    let mut found = Vec::new();
    for record in site.colocated_variants.iter().filter(|record| is_dbsnp_record_of(record, asked)).take(MAX_RSIDS) {
        if !record.pubmed.is_empty() {
            let shown: Vec<String> = record.pubmed.iter().take(MAX_PUBMED_IDS_WRITTEN).map(u64::to_string).collect();
            let more = record.pubmed.len().saturating_sub(MAX_PUBMED_IDS_WRITTEN);
            let more = if more > 0 { format!(" and {more} more") } else { String::new() };
            found.push(Finding {
                population: None,
                pmids: record.pubmed.iter().take(MAX_PUBMED_IDS_WRITTEN).copied().collect(),
                measure: Some(Measure::Citations),
                source: "PubMed (Ensembl VEP)".to_string(),
                text: format!(
                    "{} is cited in {} PubMed records. PubMed IDs: {}{more}",
                    record.id,
                    record.pubmed.len(),
                    shown.join(", ")
                ),
            });
        }
    }
    found.extend(prediction_findings(site, asked)?);
    if found.iter().any(|item| item.text.chars().count() > classivar_core::case::MAX_OBSERVATION_CHARS) {
        return Err(SourceError::Unexpected("A finding exceeds the observation length limit".into()));
    }
    Ok(found)
}

fn check_unit_score(value: f64, label: &str) -> Result<f64, SourceError> {
    if !value.is_finite() || !(0.0..=1.0).contains(&value) {
        return Err(SourceError::Unexpected(format!("Ensembl reported an invalid {label} score")));
    }
    Ok(value)
}

fn spliceai_finding(place: &str, sp: &RawSpliceAi) -> Result<Option<Finding>, SourceError> {
    let mut parts = Vec::new();
    let mut max_delta: Option<f64> = None;
    for (name, raw) in [("AG", sp.ds_ag), ("AL", sp.ds_al), ("DG", sp.ds_dg), ("DL", sp.ds_dl)] {
        if let Some(val) = raw {
            let v = check_unit_score(val, "SpliceAI")?;
            max_delta = Some(max_delta.map_or(v, |prev| prev.max(v)));
            parts.push(format!("{name} {v:.2}"));
        }
    }
    Ok(max_delta.map(|value| {
        let text = format!("{place}: max delta {value:.2} ({})", parts.join(", "));
        Finding::new("SpliceAI (Ensembl VEP)", text, Some(Measure::Score { tool: Tool::SpliceAi, value }))
    }))
}

/// Predictions for a named transcript of this allele: the
/// MANE Select transcript, or the canonical one when there is no MANE Select.
fn prediction_findings(site: &RawSite, asked: &Located) -> Result<Vec<Finding>, SourceError> {
    let (_, _, added) = asked.placed.edit();
    let alternate = allele(added);
    let for_allele = || site.transcript_consequences.iter().filter(|t| t.variant_allele.as_deref() == Some(alternate));
    let Some(transcript) =
        for_allele().find(|t| t.mane_select.is_some()).or_else(|| for_allele().find(|t| t.canonical == Some(1)))
    else {
        return Ok(Vec::new());
    };
    let gene = transcript.gene_symbol.as_deref().unwrap_or("unknown gene");
    let transcript_name = match &transcript.mane_select {
        Some(refseq) => format!("{refseq} (Ensembl {}, MANE Select)", transcript.transcript_id),
        None => format!("Ensembl {} (canonical)", transcript.transcript_id),
    };
    let place = match (&transcript.amino_acids, transcript.protein_start) {
        // Proteins are named from the last position of a repeat, and the app asks about the
        // first one. For an insertion or deletion the amino acid number could be wrong.
        (Some(amino_acids), Some(position)) if asked.bases.is_none() => {
            format!("{gene} {transcript_name}, amino acids {amino_acids} at position {position}")
        }
        _ => format!("{gene} {transcript_name}"),
    };
    let mut found = Vec::new();
    if let Some(revel) = transcript.revel {
        let value = check_unit_score(revel, "REVEL")?;
        let measure = Measure::Score { tool: Tool::Revel, value };
        found.push(Finding::new("REVEL (Ensembl VEP)", format!("{place}: score {value:.3}"), Some(measure)));
    }
    if let Some(sp) = &transcript.spliceai
        && let Some(item) = spliceai_finding(&place, sp)?
    {
        found.push(item);
    }
    Ok(found)
}
