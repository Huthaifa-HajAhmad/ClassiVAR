use super::*;
use crate::{Measure, Tool};

const RS1801133_A: &str = include_str!("../../tests/fixtures/vep-rs1801133-a-grch38.json");
const RS1801133_C: &str = include_str!("../../tests/fixtures/vep-rs1801133-c-grch38.json");
const RS1801133_A_GRCH37: &str = include_str!("../../tests/fixtures/vep-rs1801133-a-grch37.json");
const NOVEL_CHR1: &str = include_str!("../../tests/fixtures/vep-chr1-11856378-t-a-grch38.json");
const SAME_BASE_REFUSAL: &str = include_str!("../../tests/fixtures/vep-error-same-base-chrx.json");

fn change(chromosome: &str, position: u64, reference: &str, alternate: &str) -> Substitution {
    let id =
        classivar_core::variant::accessions::accession(classivar_core::variant::Build::GRCh38, chromosome).unwrap();
    Substitution::from_grch38(&format!("{id}:g.{position}{reference}>{alternate}")).unwrap()
}

fn read(status: u16, body: &str, snv: &Substitution) -> Result<Vec<Finding>, SourceError> {
    read::read_reply(status, body, snv)
}

fn finding<'a>(findings: &'a [Finding], source_starts_with: &str) -> &'a Finding {
    let matching: Vec<&Finding> = findings.iter().filter(|f| f.source.starts_with(source_starts_with)).collect();
    let [only] = matching.as_slice() else {
        panic!("expected one finding from {source_starts_with}, found {}: {findings:?}", matching.len());
    };
    only
}

#[test]
fn grch38_x_chromosome_is_kept_in_the_request() {
    let x = change("X", 2781479, "G", "A");
    assert!(region_url(&x).ends_with("X:2781479-2781479:1/A"));
}

#[test]
fn the_request_names_the_grch38_service_and_one_base() {
    let url = region_url(&change("1", 11796321, "G", "A"));
    assert_eq!(url, "https://rest.ensembl.org/vep/human/region/1:11796321-11796321:1/A");
    assert!(!url.contains("grch37"), "GRCh38 is the default service, not the GRCh37 one");
}

#[test]
fn a_registered_rsid_gives_population_predictor_and_publication_findings_with_their_sources() {
    let findings = read(200, RS1801133_A, &change("1", 11796321, "G", "A")).expect("a valid answer");
    assert!(findings.iter().all(|f| f.source.contains("Ensembl VEP")), "every source names where it came through");
    assert!(findings.iter().all(|f| f.text.chars().count() <= 2000), "text fits an observation");
    assert!(finding(&findings, "1000 Genomes").text.contains("0.2454"));
    assert!(finding(&findings, "gnomAD exomes").text.contains("0.3227"));
    assert!(finding(&findings, "gnomAD genomes").text.contains("0.2752"));
    let sift = finding(&findings, "SIFT");
    assert!(sift.text.contains("deleterious") && sift.text.contains("NM_005957.5"), "{}", sift.text);
    let polyphen = finding(&findings, "PolyPhen-2");
    assert!(polyphen.text.contains("probably_damaging") && polyphen.text.contains("0.943"), "{}", polyphen.text);
    assert!(finding(&findings, "PubMed").text.contains("rs1801133"));
}

#[test]
fn predictions_are_read_for_the_base_asked_about_and_not_the_other_one() {
    let findings = read(200, RS1801133_C, &change("1", 11796321, "G", "C")).expect("a valid answer");
    let polyphen = finding(&findings, "PolyPhen-2");
    assert!(polyphen.text.contains("possibly_damaging"), "{}", polyphen.text);
    assert!(!findings.iter().any(|f| f.text.contains("probably_damaging")), "the A-allele score must not appear");
    assert!(
        !findings.iter().any(|f| f.source.starts_with("gnomAD") || f.source.starts_with("1000 Genomes")),
        "no frequency is stored for this base, so none is reported: {findings:?}"
    );
    assert!(finding(&findings, "PubMed").text.contains("114"), "the rsID's citations still apply");
}

#[test]
fn a_publication_list_is_counted_in_full_but_only_the_first_ten_ids_are_written_out() {
    let findings = read(200, RS1801133_A, &change("1", 11796321, "G", "A")).expect("a valid answer");
    let publications = finding(&findings, "PubMed");
    assert_eq!(publications.pmids.len(), 10);
    assert!(publications.pmids.iter().all(|id| publications.text.contains(&id.to_string())));
    let text = &publications.text;
    let listed = text.split_once("PubMed IDs: ").map(|(_, ids)| ids.split(", ").count());
    assert_eq!(listed, Some(10), "{text}");
    assert!(text.contains("114 PubMed records"), "{text}");
    assert!(text.contains("104 more"), "{text}");
}

#[test]
fn a_site_with_no_rsid_and_no_predictions_gives_no_findings_which_is_not_an_error() {
    let findings = read(200, NOVEL_CHR1, &change("1", 11856378, "T", "A")).expect("the service answered");
    assert_eq!(findings, Vec::new(), "the service had nothing for this base");
}

#[test]
fn a_reference_base_that_differs_from_the_genome_is_refused_with_the_genome_base() {
    let error = read(200, RS1801133_A, &change("1", 11796321, "C", "A")).unwrap_err();
    let SourceError::Refused(reason) = error else { panic!("{error:?}") };
    assert!(reason.contains("has G at chr1:11796321, not C"), "{reason}");
}

#[test]
fn an_answer_for_another_build_is_not_used() {
    let error = read(200, RS1801133_A_GRCH37, &change("1", 11796321, "G", "A")).unwrap_err();
    let SourceError::Unexpected(reason) = error else { panic!("{error:?}") };
    assert!(reason.contains("GRCh37") && reason.contains("GRCh38"), "{reason}");
}

#[test]
fn an_answer_for_another_position_is_not_used() {
    let error = read(200, RS1801133_A, &change("1", 11796322, "G", "A")).unwrap_err();
    assert!(matches!(error, SourceError::Unexpected(_)), "{error:?}");
}

#[test]
fn a_refusal_keeps_the_service_own_words() {
    let error = read(400, SAME_BASE_REFUSAL, &change("X", 2781479, "G", "A")).unwrap_err();
    let SourceError::Refused(reason) = error else { panic!("{error:?}") };
    assert!(reason.contains("matches reference [A]"), "{reason}");
}

#[test]
fn an_answer_that_is_not_a_variant_record_or_an_empty_list_is_unexpected() {
    let snv = change("1", 11796321, "G", "A");
    assert!(matches!(read(200, "<html>maintenance</html>", &snv), Err(SourceError::Unexpected(_))));
    assert!(matches!(read(200, "[]", &snv), Err(SourceError::Unexpected(_))));
    assert!(matches!(read(404, "", &snv), Err(SourceError::Status(404))));
}

#[test]
#[ignore = "calls the live Ensembl VEP service"]
fn live_known_snvs_give_their_findings_and_a_wrong_base_is_refused() {
    let findings = lookup(change("1", 11796321, "G", "A")).expect("the service answers");
    assert!(findings.iter().any(|f| f.source.starts_with("SIFT")), "{findings:?}");
    assert!(findings.iter().any(|f| f.source.starts_with("gnomAD exomes")), "{findings:?}");
    let refused = lookup(change("1", 11796321, "C", "A")).unwrap_err();
    assert!(refused.to_string().contains("has G at chr1:11796321"), "{refused}");
    // TP53 c.524G>A is written on the gene's minus strand; on the forward strand it is C>T.
    let forward = lookup(change("17", 7675088, "G", "A")).unwrap_err();
    assert!(forward.to_string().contains("has C at chr17:7675088"), "{forward}");
    let tp53 = lookup(change("17", 7675088, "C", "T")).expect("the service answers");
    assert!(tp53.iter().any(|f| f.text.contains("NM_000546.6")), "{tp53:?}");
}

#[test]
fn impossible_frequency_is_a_failed_response() {
    let bad = RS1801133_A.replace("0.3227", "1.3227");
    assert!(read(200, &bad, &change("1", 11796321, "G", "A")).is_err());
}

#[test]
fn a_finding_must_fit_in_a_saved_observation() {
    let long = "X".repeat(classivar_core::case::MAX_OBSERVATION_CHARS);
    let body = RS1801133_A.replace("MTHFR", &long);
    let answer = read(200, &body, &change("1", 11796321, "G", "A"));
    assert!(matches!(answer, Err(SourceError::Unexpected(_))));
}

#[test]
fn extracts_revel_and_spliceai_and_rejects_out_of_range_scores() {
    let mut doc: serde_json::Value = serde_json::from_str(RS1801133_A).unwrap();
    let tc = doc[0]["transcript_consequences"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|t| t["mane_select"].is_string() && t["variant_allele"] == "A")
        .unwrap();
    tc["revel"] = serde_json::json!(0.405);
    tc["spliceai"] = serde_json::json!({"DS_AG":0.0,"DS_AL":0.25,"DS_DG":0.0,"DS_DL":0.0});
    let findings = read(200, &doc.to_string(), &change("1", 11796321, "G", "A")).unwrap();
    assert!(finding(&findings, "REVEL").text.contains("score 0.405"));
    assert!(finding(&findings, "SpliceAI").text.contains("max delta 0.25"));
    assert_eq!(finding(&findings, "REVEL").measure, Some(Measure::Score { tool: Tool::Revel, value: 0.405 }));
    assert_eq!(finding(&findings, "SpliceAI").measure, Some(Measure::Score { tool: Tool::SpliceAi, value: 0.25 }));
    doc[0]["transcript_consequences"]
        .as_array_mut()
        .unwrap()
        .iter_mut()
        .find(|t| t["mane_select"].is_string() && t["variant_allele"] == "A")
        .unwrap()["revel"] = serde_json::json!(1.5);
    assert!(read(200, &doc.to_string(), &change("1", 11796321, "G", "A")).is_err());
}

#[test]
fn damaged_answers_are_refused_or_read_without_a_panic() {
    let snv = change("1", 11_796_321, "G", "A");
    crate::damaged::survives(RS1801133_A, |body| read(200, body, &snv).is_ok());
}
