//! EMBL-EBI ProtVar annotations for one exact GRCh38 genomic substitution.
//! Prefers the canonical UniProt isoform and marks non-canonical fallbacks explicitly.
use crate::{Finding, SourceError};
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
    for (name, val) in [("popEVE", pe.popeve), ("EVE", pe.eve), ("ESM-1v", pe.esm1v)] {
        if let Some(v) = check_finite(val, name)? {
            out.push(Finding {
                source: format!("{name} (ProtVar)"),
                text: format!("{change} · {cons} · score {v:.3}"),
                pmids: Vec::new(),
            });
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
        out.push(Finding {
            source: "CADD (ProtVar)".into(),
            text: format!("{symbol} · PHRED-scaled score {cadd}"),
            pmids: Vec::new(),
        });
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
        out.push(Finding {
            source: "AlphaMissense (ProtVar)".into(),
            text: format!("{change}: {score:.4} ({cls})"),
            pmids: Vec::new(),
        });
    }
    push_popeve_finding(&change, iso, out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cux2() -> Substitution {
        Substitution::from_grch38("NC_000012.12:g.111263815T>C").unwrap()
    }

    const CUX2_JSON: &str = r#"{
        "assembly": "GRCh38",
        "content": {
            "inputs": [{
                "derivedGenomicVariants": [{
                    "chromosome": "12",
                    "position": 111263815,
                    "refBase": "T",
                    "altBase": "C",
                    "genes": [{
                        "geneName": "CUX2",
                        "caddScore": 26.6,
                        "isoforms": [{
                            "accession": "O14529",
                            "canonical": true,
                            "isoformPosition": 93,
                            "refAA": "Tyr",
                            "variantAA": "His",
                            "consequences": "missense",
                            "amScore": { "amPathogenicity": 0.8583, "amClass": "PATHOGENIC" },
                            "popEveScore": { "popeve": -3.824, "eve": 7.509, "esm1v": -2.821 }
                        }, {
                            "accession": "F5GWR6",
                            "canonical": false,
                            "isoformPosition": 153,
                            "refAA": "Tyr",
                            "variantAA": "His",
                            "consequences": "missense"
                        }]
                    }]
                }]
            }]
        }
    }"#;

    #[test]
    fn parses_canonical_alphamissense_cadd_and_popeve_for_matching_grch38_snv() {
        let items = read_reply(200, CUX2_JSON, cux2()).unwrap();
        assert_eq!(items.len(), 5);
        assert!(items.iter().any(|f| f.source == "AlphaMissense (ProtVar)"
            && f.text.contains("0.8583")
            && f.text.contains("PATHOGENIC")));
        assert!(items.iter().any(|f| f.source == "CADD (ProtVar)" && f.text.contains("26.6")));
        assert!(items.iter().any(|f| f.source == "popEVE (ProtVar)" && f.text.contains("-3.824")));
        assert!(items.iter().any(|f| f.source == "EVE (ProtVar)" && f.text.contains("7.509")));
        assert!(items.iter().any(|f| f.source == "ESM-1v (ProtVar)" && f.text.contains("-2.821")));
    }

    #[test]
    fn rejects_mismatched_assembly_or_allele_and_http_errors() {
        assert!(read_reply(200, &CUX2_JSON.replace("GRCh38", "GRCh37"), cux2()).is_err());
        assert!(read_reply(200, &CUX2_JSON.replace(r#""altBase": "C""#, r#""altBase": "G""#), cux2()).is_err());
        assert!(read_reply(200, "{}", cux2()).is_err());
        assert!(read_reply(404, "not found", cux2()).is_err());
        assert!(read_reply(503, "down", cux2()).is_err());
    }

    #[test]
    fn rejects_empty_mappings_invalid_scores_and_labels_non_canonical_fallback() {
        let empty = r#"{"assembly":"GRCh38","messages":["Invalid input"],"content":{"inputs":[]}}"#;
        assert!(read_reply(200, empty, cux2()).unwrap_err().to_string().contains("Invalid input"));
        let no_derived = r#"{"assembly":"GRCh38","content":{"inputs":[{"derivedGenomicVariants":[]}]}}"#;
        assert!(read_reply(200, no_derived, cux2()).is_err());
        let intergenic = r#"{"assembly":"GRCh38","content":{"inputs":[{"derivedGenomicVariants":[{"chromosome":"12","position":111263815,"refBase":"T","altBase":"C","genes":[]}]}]}}"#;
        assert_eq!(read_reply(200, intergenic, cux2()).unwrap(), vec![]);
        assert!(read_reply(200, &CUX2_JSON.replace("0.8583", "1.5"), cux2()).is_err());
        let non_canonical = CUX2_JSON.replace(r#""canonical": true"#, r#""canonical": false"#);
        let items = read_reply(200, &non_canonical, cux2()).unwrap();
        assert!(items.iter().any(|f| f.text.contains("[non-canonical]")));
    }
}
