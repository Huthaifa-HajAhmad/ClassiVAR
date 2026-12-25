//! Reads one Ensembl VEP answer for one base and turns it into findings.
//!
//! The answer is checked against the request first: the build, the place and the
//! reference base must all match. Only then are its numbers used.

use std::collections::BTreeMap;

use serde::Deserialize;

use super::{Finding, Substitution};
use crate::{Measure, SourceError, Tool};

const BUILD: &str = "GRCh38";
/// Most PubMed ids written out. The rest are counted.
const MAX_PUBMED_IDS_WRITTEN: usize = 10;
/// Most dbSNP records of one site that are read. A site usually has one.
const MAX_RSIDS: usize = 3;

#[derive(Deserialize)]
struct RawError {
    error: String,
}

/// One answer for one base. Ensembl names the fields this module reads; the rest are ignored.
#[derive(Deserialize)]
struct RawSite {
    assembly_name: String,
    seq_region_name: String,
    start: u64,
    end: u64,
    /// The reference base and the alternate base, with a slash between, for example `G/A`.
    allele_string: String,
    #[serde(default)]
    colocated_variants: Vec<RawColocated>,
    #[serde(default)]
    transcript_consequences: Vec<RawTranscript>,
}

/// A known record at the same place: a dbSNP id (`rs…`), a COSMIC or HGMD entry, and so on.
#[derive(Deserialize)]
struct RawColocated {
    id: String,
    start: Option<u64>,
    end: Option<u64>,
    allele_string: Option<String>,
    /// Frequencies keyed by allele: `A`, `C`, and so on.
    #[serde(default)]
    frequencies: BTreeMap<String, RawFrequency>,
    #[serde(default)]
    pubmed: Vec<u64>,
}

/// Overall frequency of one allele in each dataset. `af` is 1000 Genomes,
/// `gnomade` gnomAD exomes and `gnomadg` gnomAD genomes.
#[derive(Deserialize)]
struct RawFrequency {
    af: Option<f64>,
    gnomade: Option<f64>,
    gnomadg: Option<f64>,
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
    sift_prediction: Option<String>,
    sift_score: Option<f64>,
    polyphen_prediction: Option<String>,
    polyphen_score: Option<f64>,
    revel: Option<f64>,
    spliceai: Option<RawSpliceAi>,
}

pub(crate) fn read_reply(status: u16, body: &str, snv: &Substitution) -> Result<Vec<Finding>, SourceError> {
    match status {
        200 => {
            let sites: Vec<RawSite> = serde_json::from_str(body)
                .map_err(|error| SourceError::Unexpected(format!("not a variant answer ({error})")))?;
            let [site] = <[RawSite; 1]>::try_from(sites)
                .map_err(|sites| SourceError::Unexpected(format!("{} answers for one base", sites.len())))?;
            check_site(&site, snv)?;
            findings(&site, snv)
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

/// The answer must be for this build, this place and this reference base.
fn check_site(site: &RawSite, snv: &Substitution) -> Result<(), SourceError> {
    let place = format!("chr{}:{}", snv.chromosome(), snv.position());
    if site.assembly_name != BUILD {
        return Err(SourceError::Unexpected(format!("it answered for {} and not {BUILD}", site.assembly_name)));
    }
    if site.seq_region_name != snv.chromosome() || site.start != snv.position() || site.end != snv.position() {
        return Err(SourceError::Unexpected(format!("it answered for a place other than {place}")));
    }
    let Some((genome, alternate)) = site.allele_string.split_once('/') else {
        return Err(SourceError::Unexpected(format!("no pair of bases for {place}")));
    };
    if genome != snv.reference() {
        return Err(SourceError::Refused(format!(
            "{BUILD} has {genome} at {place}, not {}. Check the build, the position and the reference base.",
            snv.reference()
        )));
    }
    if alternate != snv.alternate() {
        return Err(SourceError::Unexpected(format!("it answered with {alternate} and not {}", snv.alternate())));
    }
    Ok(())
}

fn findings(site: &RawSite, snv: &Substitution) -> Result<Vec<Finding>, SourceError> {
    let alternate = snv.alternate();
    let mut found = Vec::new();
    for record in site.colocated_variants.iter().filter(|record| is_dbsnp_record_of(record, snv)).take(MAX_RSIDS) {
        if let Some(frequency) = record.frequencies.get(alternate) {
            let datasets = [
                ("1000 Genomes (Ensembl VEP)", frequency.af),
                ("gnomAD exomes (Ensembl VEP)", frequency.gnomade),
                ("gnomAD genomes (Ensembl VEP)", frequency.gnomadg),
            ];
            if datasets.iter().filter_map(|(_, v)| *v).any(|frequency| !(0.0..=1.0).contains(&frequency)) {
                return Err(SourceError::Unexpected("Ensembl reported an allele frequency outside 0 to 1".into()));
            }
            found.extend(datasets.into_iter().filter_map(|(source, value)| {
                value.map(|value| {
                    let text = format!("{}, allele {alternate}: overall frequency {value}", record.id);
                    Finding::new(source, text, Some(Measure::Frequency { value }))
                })
            }));
        }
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
    found.extend(prediction_findings(site, alternate)?);
    if found.iter().any(|item| item.text.chars().count() > classivar_core::case::MAX_OBSERVATION_CHARS) {
        return Err(SourceError::Unexpected("A finding exceeds the observation length limit".into()));
    }
    Ok(found)
}

/// Is this record a dbSNP entry (`rs…`) at exactly this place, with single-base
/// alleles that include both the reference and the alternate?
fn is_dbsnp_record_of(record: &RawColocated, snv: &Substitution) -> bool {
    let Some(alleles) = record.allele_string.as_deref() else { return false };
    let reference = snv.reference();
    let alternate = snv.alternate();
    let alleles: Vec<&str> = alleles.split('/').collect();
    record.id.starts_with("rs")
        && record.start == Some(snv.position())
        && record.end == Some(snv.position())
        && alleles.iter().all(|allele| allele.len() == 1)
        && alleles.contains(&reference)
        && alleles.contains(&alternate)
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
fn prediction_findings(site: &RawSite, alternate: &str) -> Result<Vec<Finding>, SourceError> {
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
        (Some(amino_acids), Some(position)) => {
            format!("{gene} {transcript_name}, amino acids {amino_acids} at position {position}")
        }
        _ => format!("{gene} {transcript_name}"),
    };
    let mut found = Vec::new();
    if let Some(prediction) = &transcript.sift_prediction {
        let text = format!("{place}: {prediction}{}", score_text(transcript.sift_score));
        let measure = transcript.sift_score.map(|value| Measure::Score { tool: Tool::Sift, value });
        found.push(Finding::new("SIFT (Ensembl VEP)", text, measure));
    }
    if let Some(prediction) = &transcript.polyphen_prediction {
        let text = format!("{place}: {prediction}{}", score_text(transcript.polyphen_score));
        let measure = transcript.polyphen_score.map(|value| Measure::Score { tool: Tool::PolyPhen2, value });
        found.push(Finding::new("PolyPhen-2 (Ensembl VEP)", text, measure));
    }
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

fn score_text(score: Option<f64>) -> String {
    score.map(|score| format!(", score {score}")).unwrap_or_default()
}
