//! MyVariant.info annotations for one exact GRCh38 genomic substitution.
use crate::{Finding, Measure, SourceError, Tool};
use classivar_core::variant::Substitution;
use serde::Deserialize;

const FIELDS: &str = "chrom,hg38,vcf,dbnsfp.alfa.total,dbnsfp.cadd.phred,dbsnp.citations,dbsnp.rsid";

pub fn lookup(allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    let name = allele.to_string().replace('>', "%3E");
    let reply = crate::get(
        &format!("https://myvariant.info/v1/variant/{name}"),
        &[("assembly", "hg38"), ("fields", FIELDS)],
        "application/json",
        256 * 1024,
    )?;
    answer(reply.status, &reply.body, allele)
}

fn answer(status: u16, body: &str, allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    match status {
        200 => parse(body, allele),
        404 if serde_json::from_str::<serde_json::Value>(body)
            .is_ok_and(|body| body["success"] == false && body["code"] == 404 && body["error"] == "Not Found.") =>
        {
            Ok(Vec::new())
        }
        other => Err(SourceError::Status(other)),
    }
}

#[derive(Deserialize)]
struct Record {
    #[serde(rename = "_id")]
    id: String,
    chrom: String,
    hg38: Interval,
    vcf: Change,
    dbnsfp: Option<Predictions>,
    dbsnp: Option<DbSnp>,
}
#[derive(Deserialize)]
struct Interval {
    start: u64,
    end: u64,
}
#[derive(Deserialize)]
struct Change {
    #[serde(rename = "ref")]
    reference: String,
    alt: String,
    position: String,
}
#[derive(Deserialize)]
struct Predictions {
    alfa: Option<Alfa>,
    cadd: Option<Score>,
}
#[derive(Deserialize)]
struct Alfa {
    total: Option<Counts>,
}
#[derive(Deserialize)]
struct Counts {
    ac: u64,
    an: u64,
}
#[derive(Deserialize)]
struct Score {
    phred: Option<f64>,
}
#[derive(Deserialize)]
struct DbSnp {
    rsid: String,
    citations: Option<Citations>,
}
#[derive(Deserialize)]
#[serde(untagged)]
enum Citations {
    One(u64),
    Several(Vec<u64>),
}

fn parse(body: &str, allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    let r: Record = serde_json::from_str(body).map_err(|e| SourceError::Unexpected(e.to_string()))?;
    if r.id != allele.to_string()
        || r.chrom != allele.chromosome()
        || r.hg38.start != allele.position()
        || r.hg38.end != allele.position()
        || r.vcf.position != allele.position().to_string()
        || r.vcf.reference != allele.reference()
        || r.vcf.alt != allele.alternate()
    {
        return Err(SourceError::Unexpected("MyVariant.info returned a different allele".into()));
    }
    let mut results = Vec::new();
    if let Some(data) = r.dbnsfp {
        if let Some(Counts { ac, an }) = data.alfa.and_then(|a| a.total) {
            if ac > an {
                return Err(SourceError::Unexpected("ALFA allele count exceeds coverage".into()));
            }
            if an > 0 {
                let text = format!("Population sample · {ac} of {an} copies carried the alternate allele.");
                let measure = Measure::Frequency { value: ac as f64 / an as f64 };
                results.push(Finding::new("ALFA · dbNSFP", text, Some(measure)));
            }
        }
        if let Some(score) = data.cadd.and_then(|s| s.phred) {
            if score < 0.0 {
                return Err(SourceError::Unexpected("MyVariant.info reported an invalid CADD score".into()));
            }
            let text = format!("Computational prediction · PHRED-scaled score {score}");
            let measure = Measure::Score { tool: Tool::Cadd, value: score };
            results.push(Finding::new("CADD · dbNSFP", text, Some(measure)));
        }
    }
    if let Some(DbSnp { rsid, citations: Some(citations) }) = r.dbsnp {
        let item = references(rsid, citations)?;
        if !item.pmids.is_empty() {
            results.push(item);
        }
    }
    Ok(results)
}

fn references(rsid: String, citations: Citations) -> Result<Finding, SourceError> {
    let mut pmids = match citations {
        Citations::One(id) => vec![id],
        Citations::Several(ids) => ids,
    };
    if !rsid.strip_prefix("rs").is_some_and(|n| n.parse::<u64>().is_ok())
        || rsid.len() > 22
        || pmids.iter().any(|id| *id == 0 || *id > 999_999_999_999)
    {
        return Err(SourceError::Unexpected("Unrecognized dbSNP citation".into()));
    }
    pmids.sort_unstable();
    pmids.dedup();
    let total = pmids.len();
    pmids.truncate(20);
    let list = pmids.iter().map(u64::to_string).collect::<Vec<_>>().join(", ");
    let shown = if total > 20 { format!("First 20 of {total} PMIDs") } else { "PMIDs".to_owned() };
    Ok(Finding {
        population: None,
        source: format!("dbSNP · {rsid}"),
        text: format!("Publications linked to the site · {shown} {list}"),
        pmids,
        measure: Some(Measure::Citations),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    const RESPONSE: &str = include_str!("../tests/fixtures/myvariant-ryr1.json");
    fn allele() -> Substitution {
        Substitution::from_grch38("NC_000019.10:g.38500636C>T").unwrap()
    }
    #[test]
    fn the_real_ryr1_record_retains_counts_and_separates_publications_from_predictions() {
        let results = parse(RESPONSE, allele()).unwrap();
        assert_eq!(results.len(), 3);
        assert_eq!(results[0].measure, Some(Measure::Frequency { value: 0.0 }));
        assert_eq!(results[1].measure, Some(Measure::Score { tool: Tool::Cadd, value: 22.6 }));
        assert_eq!(results[2].measure, Some(Measure::Citations));
        assert!(results[0].text.contains("0 of 476"));
        assert!(results[1].text.contains("22.6"));
        assert_eq!(results[2].pmids, [12059893, 12434264, 16958617, 20301565]);
        assert!(results[2].source.contains("rs118192124"));
    }
    #[test]
    fn missing_coverage_is_not_an_observed_zero_and_wrong_alleles_fail() {
        let no_coverage = RESPONSE.replace(r#""an": 476"#, r#""an": 0"#);
        assert_eq!(parse(&no_coverage, allele()).unwrap().len(), 2);
        for (key, other) in [
            ("C>T", "C>A"),
            (r#""alt": "T""#, r#""alt": "G""#),
            ("38500636", "38500637"),
            (r#""ac": 0"#, r#""ac": 500"#),
            (r#""phred": 22.6"#, r#""phred": -1"#),
        ] {
            assert!(parse(&RESPONSE.replace(key, other), allele()).is_err(), "{key}");
        }
        assert!(parse("{}", allele()).is_err());
    }
    #[test]
    fn only_the_documented_missing_record_is_an_empty_answer() {
        let missing = r#"{"code":404,"success":false,"error":"Not Found."}"#;
        assert!(answer(404, missing, allele()).unwrap().is_empty());
        assert!(answer(404, "<html>not found</html>", allele()).is_err());
        assert!(answer(503, missing, allele()).is_err());
    }

    #[test]
    #[ignore = "contacts MyVariant.info"]
    fn live_ryr1_public_annotations() {
        let results = lookup(allele()).unwrap();
        assert!(results.iter().any(|f| !f.pmids.is_empty()));
    }

    #[test]
    fn damaged_answers_are_refused_or_read_without_a_panic() {
        crate::damaged::survives(RESPONSE, |body| parse(body, allele()).is_ok());
    }
}
