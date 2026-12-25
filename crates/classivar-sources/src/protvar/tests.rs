use super::*;

const RYR1_FIXTURE: &str = include_str!("../../tests/fixtures/protvar-ryr1.json");

fn ryr1() -> Substitution {
    Substitution::from_grch38("NC_000019.10:g.38500636C>T").unwrap()
}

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
fn recorded_ryr1_reply_reads_canonical_alphamissense_and_cadd() {
    let items = read_reply(200, RYR1_FIXTURE, ryr1()).unwrap();
    assert_eq!(items.len(), 2);
    assert_eq!(items[0].source, "CADD (ProtVar)");
    assert_eq!(items[0].text, "RYR1 · PHRED-scaled score 22.6");
    assert_eq!(items[1].source, "AlphaMissense (ProtVar)");
    assert_eq!(items[1].text, "RYR1 P21817 (Arg2452Trp): 0.9916 (PATHOGENIC)");
    assert_eq!(items[0].measure, Some(Measure::Score { tool: Tool::Cadd, value: 22.6 }));
    assert_eq!(items[1].measure, Some(Measure::Score { tool: Tool::AlphaMissense, value: 0.9916 }));
    assert!(items.iter().all(|f| !f.text.contains("[non-canonical]")));
    assert!(items.iter().all(|f| f.pmids.is_empty()));
}

#[test]
fn parses_canonical_alphamissense_cadd_and_popeve_for_matching_grch38_snv() {
    let items = read_reply(200, CUX2_JSON, cux2()).unwrap();
    assert_eq!(items.len(), 5);
    assert!(
        items.iter().any(|f| f.source == "AlphaMissense (ProtVar)"
            && f.text.contains("0.8583")
            && f.text.contains("PATHOGENIC"))
    );
    assert!(items.iter().any(|f| f.source == "CADD (ProtVar)" && f.text.contains("26.6")));
    assert!(items.iter().any(|f| f.source == "popEVE (ProtVar)" && f.text.contains("-3.824")));
    assert!(items.iter().any(|f| f.source == "EVE (ProtVar)" && f.text.contains("7.509")));
    assert!(items.iter().any(|f| f.source == "ESM-1v (ProtVar)" && f.text.contains("-2.821")));
}

#[test]
fn rejects_mismatched_assembly_or_allele_and_http_errors() {
    assert!(read_reply(200, &RYR1_FIXTURE.replace("GRCh38", "GRCh37"), ryr1()).is_err());
    assert!(read_reply(200, &RYR1_FIXTURE.replace(r#""altBase":"T""#, r#""altBase":"G""#), ryr1()).is_err());
    assert!(read_reply(200, "{}", ryr1()).is_err());
    assert!(read_reply(404, "not found", ryr1()).is_err());
    assert!(read_reply(503, "down", ryr1()).is_err());
    assert!(read_reply(200, "<html>error</html>", ryr1()).is_err());
}

#[test]
fn rejects_empty_mappings_invalid_scores_and_labels_non_canonical_fallback() {
    let empty = r#"{"assembly":"GRCh38","messages":["Invalid input"],"content":{"inputs":[]}}"#;
    assert!(read_reply(200, empty, ryr1()).unwrap_err().to_string().contains("Invalid input"));
    let no_derived = r#"{"assembly":"GRCh38","content":{"inputs":[{"derivedGenomicVariants":[]}]}}"#;
    assert!(read_reply(200, no_derived, ryr1()).is_err());
    let intergenic = r#"{"assembly":"GRCh38","content":{"inputs":[{"derivedGenomicVariants":[{"chromosome":"19","position":38500636,"refBase":"C","altBase":"T","genes":[]}]}]}}"#;
    assert_eq!(read_reply(200, intergenic, ryr1()).unwrap(), vec![]);
    assert!(read_reply(200, &RYR1_FIXTURE.replace("0.9916", "1.5"), ryr1()).is_err());
    assert!(read_reply(200, &RYR1_FIXTURE.replace("22.6", "-1.0"), ryr1()).is_err());
    let non_canonical = CUX2_JSON.replace(r#""canonical": true"#, r#""canonical": false"#);
    let items = read_reply(200, &non_canonical, cux2()).unwrap();
    assert!(items.iter().any(|f| f.text.contains("[non-canonical]")));
}

#[test]
#[ignore = "contacts EMBL-EBI ProtVar"]
fn live_ryr1_protvar_findings() {
    let items = lookup(ryr1()).expect("ProtVar answers");
    assert!(items.iter().any(|f| f.source == "AlphaMissense (ProtVar)" && f.text.contains("P21817")), "{items:?}");
    assert!(items.iter().any(|f| f.source == "CADD (ProtVar)" && f.text.contains("RYR1")), "{items:?}");
}

#[test]
fn damaged_answers_are_refused_or_read_without_a_panic() {
    crate::damaged::survives(RYR1_FIXTURE, |body| read_reply(200, body, ryr1()).is_ok());
}
