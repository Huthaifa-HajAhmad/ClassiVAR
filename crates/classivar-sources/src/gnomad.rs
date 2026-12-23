//! gnomAD v4.1 (`gnomad_r4`) GraphQL lookup for one exact GRCh38 genomic substitution.
//! Reports exome/genome AC/AN/AF/homozygotes/FAF95 and REVEL/SpliceAI/Pangolin predictors.
use crate::{Finding, SourceError};
use classivar_core::variant::Substitution;
use serde::Deserialize;
use serde_json::json;

const ENDPOINT: &str = "https://gnomad.broadinstitute.org/api";
const MAX_BYTES: u64 = 512 * 1024;
const QUERY: &str = "query($v:String!){variant(variantId:$v,dataset:gnomad_r4){variant_id exome{ac an af homozygote_count filters faf95{popmax popmax_population}} genome{ac an af homozygote_count filters faf95{popmax popmax_population}} in_silico_predictors{id value flags}}}";

pub fn lookup(allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    let id = format!("{}-{}-{}-{}", allele.chromosome(), allele.position(), allele.reference(), allele.alternate());
    let body = json!({ "query": QUERY, "variables": { "v": id } }).to_string();
    let reply = crate::post_json(ENDPOINT, &body, "application/json", MAX_BYTES)?;
    read_reply(reply.status, &reply.body, allele)
}

#[derive(Deserialize)]
struct GraphQlReply {
    #[serde(default)]
    errors: Vec<GraphQlError>,
    data: Option<Data>,
}

#[derive(Deserialize)]
struct GraphQlError {
    message: String,
}

#[derive(Deserialize)]
struct Data {
    variant: Option<Variant>,
}

#[derive(Deserialize)]
struct Variant {
    variant_id: String,
    exome: Option<Subset>,
    genome: Option<Subset>,
    #[serde(default)]
    in_silico_predictors: Vec<Predictor>,
}

#[derive(Deserialize)]
struct Subset {
    ac: u64,
    an: u64,
    af: Option<f64>,
    homozygote_count: Option<u64>,
    #[serde(default)]
    filters: Vec<String>,
    faf95: Option<Faf95>,
}

#[derive(Deserialize)]
struct Faf95 {
    popmax: Option<f64>,
    popmax_population: Option<String>,
}

#[derive(Deserialize)]
struct Predictor {
    id: String,
    value: String,
}

fn read_reply(status: u16, body: &str, allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    if status != 200 {
        return Err(SourceError::Status(status));
    }
    let reply: GraphQlReply = serde_json::from_str(body).map_err(|e| SourceError::Unexpected(e.to_string()))?;
    let expected =
        format!("{}-{}-{}-{}", allele.chromosome(), allele.position(), allele.reference(), allele.alternate());
    let data = reply.data.ok_or_else(|| SourceError::Unexpected("gnomAD reply omitted data".into()))?;
    let Some(variant) = data.variant else {
        if !reply.errors.is_empty() && reply.errors.iter().all(|e| e.message == "Variant not found") {
            return Ok(vec![Finding {
                source: "gnomAD v4.1".into(),
                text: format!(
                    "Absent from gnomAD v4.1 exomes and genomes ({expected}, 0 observed alleles). Verify site coverage before applying PM2."
                ),
                pmids: Vec::new(),
            }]);
        }
        if reply.errors.is_empty() {
            return Err(SourceError::Unexpected("gnomAD returned no variant record without Variant not found".into()));
        }
        let msg: String = reply.errors[0].message.chars().take(160).collect();
        return Err(SourceError::Unexpected(format!("gnomAD GraphQL error: {msg}")));
    };
    if !reply.errors.is_empty() {
        let msg: String = reply.errors[0].message.chars().take(160).collect();
        return Err(SourceError::Unexpected(format!("gnomAD GraphQL error: {msg}")));
    }
    if variant.variant_id != expected {
        return Err(SourceError::Unexpected("gnomAD returned a different variant ID".into()));
    }
    build_findings(variant)
}

fn check_unit_interval(value: Option<f64>) -> Result<Option<f64>, SourceError> {
    if let Some(v) = value
        && (!v.is_finite() || !(0.0..=1.0).contains(&v))
    {
        return Err(SourceError::Unexpected("gnomAD reported an impossible allele frequency".into()));
    }
    Ok(value)
}

fn format_subset(label: &str, s: Subset) -> Result<Finding, SourceError> {
    if s.ac > s.an {
        return Err(SourceError::Unexpected("gnomAD allele count exceeds allele number".into()));
    }
    let af = check_unit_interval(s.af)?;
    let popmax = check_unit_interval(s.faf95.as_ref().and_then(|f| f.popmax))?;
    let filter_note =
        if s.filters.is_empty() { String::new() } else { format!(" [QC filters: {}]", s.filters.join(", ")) };
    if s.an == 0 {
        return Ok(Finding {
            source: label.into(),
            text: format!("0 called alleles (AN = 0){filter_note} · verify site coverage before applying PM2"),
            pmids: Vec::new(),
        });
    }
    let af_text = af.map(|v| format!(" (AF {v:.3e})")).unwrap_or_default();
    let hom_text = s.homozygote_count.map(|h| format!(", {h} homozygotes")).unwrap_or_default();
    let faf_text = match (popmax, s.faf95.and_then(|f| f.popmax_population)) {
        (Some(v), Some(pop)) => format!(", FAF95 popmax {v:.3e} ({pop})"),
        (Some(v), None) => format!(", FAF95 popmax {v:.3e}"),
        (None, _) => String::new(),
    };
    Ok(Finding {
        source: label.into(),
        text: format!("{} of {} alleles{af_text}{hom_text}{faf_text}{filter_note}", s.ac, s.an),
        pmids: Vec::new(),
    })
}

fn build_findings(variant: Variant) -> Result<Vec<Finding>, SourceError> {
    let mut out = Vec::new();
    if let Some(ex) = variant.exome {
        out.push(format_subset("gnomAD v4.1 exomes", ex)?);
    }
    if let Some(ge) = variant.genome {
        out.push(format_subset("gnomAD v4.1 genomes", ge)?);
    }
    for pred in variant.in_silico_predictors {
        let source = match pred.id.as_str() {
            "revel_max" => "REVEL (gnomAD v4.1)",
            "spliceai_ds_max" => "SpliceAI (gnomAD v4.1)",
            "pangolin_largest_ds" => "Pangolin (gnomAD v4.1)",
            _ => continue,
        };
        out.push(Finding {
            source: source.into(),
            text: format!("Computational prediction · score {}", pred.value),
            pmids: Vec::new(),
        });
    }
    if out.is_empty() {
        out.push(Finding {
            source: "gnomAD v4.1".into(),
            text: "Listed in gnomAD v4.1 with no exome or genome allele counts (AN = 0). Verify site coverage before applying PM2.".into(),
            pmids: Vec::new(),
        });
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ryr1() -> Substitution {
        Substitution::from_grch38("NC_000019.10:g.38500636C>T").unwrap()
    }

    fn cux2() -> Substitution {
        Substitution::from_grch38("NC_000012.12:g.111263815T>C").unwrap()
    }

    const RYR1_JSON: &str = r#"{
        "data": {
            "variant": {
                "variant_id": "19-38500636-C-T",
                "exome": {
                    "ac": 1,
                    "an": 1461264,
                    "af": 6.84339037983554e-7,
                    "homozygote_count": 0,
                    "faf95": { "popmax": 0.00001, "popmax_population": "nfe" }
                },
                "genome": null,
                "in_silico_predictors": [
                    { "id": "revel_max", "value": "0.828", "flags": [] },
                    { "id": "spliceai_ds_max", "value": "0.00", "flags": [] },
                    { "id": "pangolin_largest_ds", "value": "-0.0200", "flags": [] },
                    { "id": "cadd", "value": "24.7", "flags": [] }
                ]
            }
        }
    }"#;

    const ABSENT_JSON: &str = r#"{
        "errors": [{ "message": "Variant not found" }],
        "data": { "variant": null }
    }"#;

    #[test]
    fn parses_exome_counts_faf95_and_in_silico_predictors() {
        let items = read_reply(200, RYR1_JSON, ryr1()).unwrap();
        assert!(items.iter().any(|f| f.source == "gnomAD v4.1 exomes"
            && f.text.contains("1 of 1461264")
            && f.text.contains("0 homozygotes")
            && f.text.contains("FAF95 popmax")));
        assert!(items.iter().any(|f| f.source.contains("REVEL") && f.text.contains("0.828")));
        assert!(items.iter().any(|f| f.source.contains("SpliceAI") && f.text.contains("0.00")));
        assert!(items.iter().any(|f| f.source.contains("Pangolin") && f.text.contains("-0.0200")));
    }

    #[test]
    fn only_explicit_variant_not_found_reports_absence_and_errors_fail() {
        let absent = read_reply(200, ABSENT_JSON, cux2()).unwrap();
        assert_eq!(absent.len(), 1);
        assert!(absent[0].text.contains("Absent from gnomAD v4.1"));
        assert!(read_reply(200, &RYR1_JSON.replace("19-38500636-C-T", "19-38500637-C-T"), ryr1()).is_err());
        assert!(read_reply(200, &RYR1_JSON.replace(r#""ac": 1"#, r#""ac": 2000000"#), ryr1()).is_err());
        assert!(
            read_reply(200, r#"{"errors":[{"message":"Internal error"}],"data":{"variant":null}}"#, cux2()).is_err()
        );
        assert!(read_reply(200, r#"{"data":{"variant":null}}"#, cux2()).is_err());
        assert!(read_reply(200, &RYR1_JSON.replace("6.84339037983554e-7", "1.5"), ryr1()).is_err());
        assert!(read_reply(200, "{}", cux2()).is_err());
        assert!(read_reply(502, ABSENT_JSON, cux2()).is_err());
    }

    #[test]
    fn reports_qc_filters_zero_coverage_and_listed_variant_without_counts() {
        let filtered = r#"{"data":{"variant":{"variant_id":"19-38500636-C-T","exome":{"ac":0,"an":0,"filters":["AC0"]},"genome":null,"in_silico_predictors":[]}}}"#;
        let items = read_reply(200, filtered, ryr1()).unwrap();
        assert_eq!(items.len(), 1);
        assert!(items[0].text.contains("AN = 0"));
        assert!(items[0].text.contains("[QC filters: AC0]"));
        let empty_listed = r#"{"data":{"variant":{"variant_id":"19-38500636-C-T","exome":null,"genome":null,"in_silico_predictors":[]}}}"#;
        let items = read_reply(200, empty_listed, ryr1()).unwrap();
        assert_eq!(items.len(), 1);
        assert!(items[0].text.contains("no exome or genome allele counts"));
    }
}
