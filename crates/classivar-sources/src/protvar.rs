//! EMBL-EBI ProtVar annotations for one exact GRCh38 genomic substitution.
//! Prefers the canonical UniProt isoform and marks non-canonical fallbacks explicitly.
use crate::{Finding, Measure, SourceError, Tool};
use classivar_core::variant::Substitution;
use serde::Deserialize;

const BASE: &str = "https://www.ebi.ac.uk/ProtVar/api/mapping";
const MAX_BYTES: u64 = 512 * 1024;

pub fn lookup(allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    let q = format!("{}-{}-{}-{}", allele.chromosome(), allele.position(), allele.reference(), allele.alternate());
    let reply = crate::get(BASE, &[("q", &q), ("assembly", "GRCh38")], "application/json", MAX_BYTES)?;
    read_reply(reply.status, &reply.body, allele)
}

#[derive(Deserialize)]
struct Envelope {
    assembly: Option<String>,
    #[serde(default)]
    messages: Vec<String>,
    content: Content,
}

#[derive(Deserialize)]
struct Content {
    #[serde(default)]
    inputs: Vec<InputItem>,
}

#[derive(Deserialize)]
struct InputItem {
    #[serde(default)]
    messages: Vec<String>,
    #[serde(default, rename = "derivedGenomicVariants")]
    derived: Vec<DerivedVariant>,
}

#[derive(Deserialize)]
struct DerivedVariant {
    chromosome: String,
    position: u64,
    #[serde(rename = "refBase")]
    ref_base: String,
    #[serde(rename = "altBase")]
    alt_base: String,
    #[serde(default)]
    genes: Vec<GeneHit>,
}

#[derive(Deserialize)]
struct GeneHit {
    #[serde(rename = "geneName")]
    gene_name: Option<String>,
    #[serde(rename = "caddScore")]
    cadd_score: Option<f64>,
    #[serde(default)]
    isoforms: Vec<Isoform>,
}

#[derive(Deserialize)]
struct Isoform {
    accession: String,
    #[serde(default)]
    canonical: bool,
    #[serde(rename = "isoformPosition")]
    position: Option<u64>,
    #[serde(rename = "refAA")]
    ref_aa: Option<String>,
    #[serde(rename = "variantAA")]
    variant_aa: Option<String>,
    consequences: Option<String>,
    #[serde(rename = "amScore")]
    am_score: Option<AmScore>,
    #[serde(rename = "popEveScore")]
    pop_eve_score: Option<PopEveScore>,
}

#[derive(Deserialize)]
struct AmScore {
    #[serde(rename = "amPathogenicity")]
    pathogenicity: Option<f64>,
    #[serde(rename = "amClass")]
    class: Option<String>,
}

#[derive(Deserialize)]
struct PopEveScore {
    popeve: Option<f64>,
    eve: Option<f64>,
    esm1v: Option<f64>,
}

fn read_reply(status: u16, body: &str, allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    if status != 200 {
        return Err(SourceError::Status(status));
    }
    let env: Envelope = serde_json::from_str(body).map_err(|e| SourceError::Unexpected(e.to_string()))?;
    if env.assembly.as_deref() != Some("GRCh38") {
        return Err(SourceError::Unexpected("ProtVar answered for an unexpected genome assembly".into()));
    }
    let first_msg = first_message(&env.messages, &env.content.inputs);
    let mut derived_count = 0usize;
    let mut findings = Vec::new();
    for derived in env.content.inputs.into_iter().flat_map(|i| i.derived) {
        derived_count += 1;
        if !matches_allele(&derived, allele) {
            return Err(SourceError::Unexpected("ProtVar returned a different allele".into()));
        }
        for gene in derived.genes {
            collect_gene_findings(gene, &mut findings)?;
        }
    }
    if derived_count == 0 {
        let reason = first_msg
            .map(|m| format!("ProtVar returned no mapped genomic variant: {m}"))
            .unwrap_or_else(|| "ProtVar returned no mapped genomic variant".into());
        return Err(SourceError::Unexpected(reason));
    }
    Ok(findings)
}

fn first_message(top: &[String], inputs: &[InputItem]) -> Option<String> {
    let raw =
        top.iter().chain(inputs.iter().flat_map(|i| i.messages.iter())).map(|s| s.trim()).find(|s| !s.is_empty())?;
    Some(raw.chars().take(160).collect())
}

fn matches_allele(derived: &DerivedVariant, allele: Substitution) -> bool {
    derived.chromosome == allele.chromosome()
        && derived.position == allele.position()
        && derived.ref_base.eq_ignore_ascii_case(allele.reference())
        && derived.alt_base.eq_ignore_ascii_case(allele.alternate())
}

fn check_finite(value: Option<f64>, label: &str) -> Result<Option<f64>, SourceError> {
    if let Some(v) = value
        && !v.is_finite()
    {
        return Err(SourceError::Unexpected(format!("ProtVar reported a non-finite {label} score")));
    }
    Ok(value)
}

fn push_popeve_finding(change: &str, iso: &Isoform, out: &mut Vec<Finding>) -> Result<(), SourceError> {
    let Some(pe) = &iso.pop_eve_score else { return Ok(()) };
    let cons = iso.consequences.as_deref().unwrap_or("variant");
    let scores = [("popEVE", Tool::PopEve, pe.popeve), ("EVE", Tool::Eve, pe.eve), ("ESM-1v", Tool::Esm1v, pe.esm1v)];
    for (name, tool, val) in scores {
        if let Some(value) = check_finite(val, name)? {
            let text = format!("{change} · {cons} · score {value:.3}");
            out.push(Finding::new(format!("{name} (ProtVar)"), text, Some(Measure::Score { tool, value })));
        }
    }
    Ok(())
}

fn collect_gene_findings(gene: GeneHit, out: &mut Vec<Finding>) -> Result<(), SourceError> {
    let symbol = gene.gene_name.as_deref().unwrap_or("Gene");
    if let Some(cadd) = check_finite(gene.cadd_score, "CADD")? {
        if cadd < 0.0 {
            return Err(SourceError::Unexpected("ProtVar reported an invalid CADD score".into()));
        }
        let measure = Measure::Score { tool: Tool::Cadd, value: cadd };
        out.push(Finding::new("CADD (ProtVar)", format!("{symbol} · PHRED-scaled score {cadd}"), Some(measure)));
    }
    let Some(iso) = gene.isoforms.iter().find(|i| i.canonical).or_else(|| gene.isoforms.first()) else {
        return Ok(());
    };
    let mut change = match (&iso.ref_aa, iso.position, &iso.variant_aa) {
        (Some(r), Some(p), Some(a)) => format!("{symbol} {} ({r}{p}{a})", iso.accession),
        _ => format!("{symbol} {}", iso.accession),
    };
    if !iso.canonical {
        change.push_str(" [non-canonical]");
    }
    if let Some(am) = &iso.am_score
        && let Some(score) = check_finite(am.pathogenicity, "AlphaMissense")?
    {
        if !(0.0..=1.0).contains(&score) {
            return Err(SourceError::Unexpected("ProtVar reported an out-of-range AlphaMissense score".into()));
        }
        let cls = am.class.as_deref().unwrap_or("unspecified");
        let measure = Measure::Score { tool: Tool::AlphaMissense, value: score };
        out.push(Finding::new("AlphaMissense (ProtVar)", format!("{change}: {score:.4} ({cls})"), Some(measure)));
    }
    push_popeve_finding(&change, iso, out)
}

#[cfg(test)]
mod tests;
