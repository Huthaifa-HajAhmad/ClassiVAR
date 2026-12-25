use super::*;
use crate::place::test_indels::{brca1_dup, cftr_del};
use crate::{Measure, Tool};

const RS1801133_A: &str = include_str!("../../tests/fixtures/vep-rs1801133-a-grch38.json");
const RS1801133_C: &str = include_str!("../../tests/fixtures/vep-rs1801133-c-grch38.json");
const RS1801133_A_GRCH37: &str = include_str!("../../tests/fixtures/vep-rs1801133-a-grch37.json");
const NOVEL_CHR1: &str = include_str!("../../tests/fixtures/vep-chr1-11856378-t-a-grch38.json");
const BRCA1_DUP: &str = include_str!("../../tests/fixtures/vep-brca1-5266dup-grch38.json");
const CFTR_DEL: &str = include_str!("../../tests/fixtures/vep-cftr-f508del-grch38.json");
const SAME_BASE_REFUSAL: &str = include_str!("../../tests/fixtures/vep-error-same-base-chrx.json");

fn change(chromosome: &str, position: u64, reference: &str, alternate: &str) -> Located {
    locate(&small_change(chromosome, position, reference, alternate)).expect("one base needs no request")
}

fn small_change(chromosome: &str, position: u64, reference: &str, alternate: &str) -> SmallChange {
    let id =
        classivar_core::variant::accessions::accession(classivar_core::variant::Build::GRCh38, chromosome).unwrap();
    SmallChange::from_grch38(&format!("{id}:g.{position}{reference}>{alternate}")).unwrap()
}

fn read(status: u16, body: &str, asked: &Located) -> Result<Vec<Finding>, SourceError> {
    read::read_reply(status, body, asked)
}

fn finding<'a>(findings: &'a [Finding], source_starts_with: &str) -> &'a Finding {
    let matching: Vec<&Finding> = findings.iter().filter(|f| f.source.starts_with(source_starts_with)).collect();
    let [only] = matching.as_slice() else {
        panic!("expected one finding from {source_starts_with}, found {}: {findings:?}", matching.len());
    };
    only
}

/// The recorded answer with scores for the transcript of `allele`. Ensembl sends them when asked.
fn with_scores(revel: f64, allele: &str) -> String {
    let mut doc: serde_json::Value = serde_json::from_str(RS1801133_A).unwrap();
    let transcripts = doc[0]["transcript_consequences"].as_array_mut().unwrap();
    let transcript = transcripts.iter_mut().find(|t| t["mane_select"].is_string()).unwrap();
    transcript["variant_allele"] = serde_json::json!(allele);
    transcript["revel"] = serde_json::json!(revel);
    transcript["spliceai"] = serde_json::json!({"DS_AG":0.0,"DS_AL":0.25,"DS_DG":0.0,"DS_DL":0.0});
    doc.to_string()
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
fn scores_and_publications_are_read_and_frequencies_are_left_to_gnomad() {
    let findings = read(200, &with_scores(0.405, "A"), &change("1", 11796321, "G", "A")).expect("a valid answer");
    let sources: Vec<_> = findings.iter().map(|f| f.source.as_str()).collect();
    assert_eq!(sources, ["PubMed (Ensembl VEP)", "REVEL (Ensembl VEP)", "SpliceAI (Ensembl VEP)"]);
    let revel = finding(&findings, "REVEL");
    assert!(revel.text.contains("score 0.405") && revel.text.contains("NM_005957.5"), "{}", revel.text);
    assert_eq!(revel.measure, Some(Measure::Score { tool: Tool::Revel, value: 0.405 }));
    let spliceai = finding(&findings, "SpliceAI");
    assert!(spliceai.text.contains("max delta 0.25"));
    assert_eq!(spliceai.measure, Some(Measure::Score { tool: Tool::SpliceAi, value: 0.25 }));
    assert_eq!(finding(&findings, "PubMed").measure, Some(Measure::Citations));
}

#[test]
fn an_impossible_score_is_a_failed_answer() {
    let asked = change("1", 11796321, "G", "A");
    let splicing = with_scores(0.405, "A").replace("\"DS_AL\":0.25", "\"DS_AL\":1.25");
    for body in [with_scores(1.5, "A"), with_scores(-0.1, "A"), splicing] {
        assert!(matches!(read(200, &body, &asked), Err(SourceError::Unexpected(_))));
    }
}

#[test]
fn a_score_for_another_base_is_not_used_but_the_citations_of_the_site_are() {
    let findings = read(200, &with_scores(0.405, "T"), &change("1", 11796321, "G", "A")).expect("a valid answer");
    assert!(!findings.iter().any(|f| f.source.starts_with("REVEL")), "{findings:?}");
    let other = read(200, RS1801133_C, &change("1", 11796321, "G", "C")).expect("a valid answer");
    assert!(finding(&other, "PubMed").text.contains("114"));
}

#[test]
fn a_finding_must_fit_in_a_saved_observation() {
    let long = "X".repeat(classivar_core::case::MAX_OBSERVATION_CHARS);
    let body = with_scores(0.405, "A").replace("MTHFR", &long);
    let answer = read(200, &body, &change("1", 11796321, "G", "A"));
    assert!(matches!(answer, Err(SourceError::Unexpected(_))));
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
    let findings = lookup(&small_change("1", 11796321, "G", "A")).expect("the service answers");
    assert!(findings.iter().any(|f| f.source.starts_with("REVEL")), "{findings:?}");
    let refused = lookup(&small_change("1", 11796321, "C", "A")).unwrap_err();
    assert!(refused.to_string().contains("has G at chr1:11796321"), "{refused}");
    // TP53 c.524G>A is written on the gene's minus strand; on the forward strand it is C>T.
    let forward = lookup(&small_change("17", 7675088, "G", "A")).unwrap_err();
    assert!(forward.to_string().contains("has C at chr17:7675088"), "{forward}");
    let tp53 = lookup(&small_change("17", 7675088, "C", "T")).expect("the service answers");
    assert!(tp53.iter().any(|f| f.text.contains("NM_000546.6")), "{tp53:?}");
}

#[test]
fn damaged_answers_are_refused_or_read_without_a_panic() {
    let snv = change("1", 11_796_321, "G", "A");
    crate::damaged::survives(&with_scores(0.405, "A"), |body| read(200, body, &snv).is_ok());
    crate::damaged::survives(CFTR_DEL, |body| read(200, body, &cftr_del()).is_ok());
}

#[test]
fn an_insertion_lies_between_two_bases_and_a_deletion_adds_nothing() {
    let address = |asked: &Located| {
        region_url(asked).rsplit_once('/').map(|(place, bases)| (place.to_string(), bases.to_string()))
    };
    let place = |region: &str, bases: &str| {
        Some((format!("https://rest.ensembl.org/vep/human/region/{region}:1"), bases.into()))
    };
    assert_eq!(address(&brca1_dup()), place("17:43057063-43057062", "G"));
    assert_eq!(address(&cftr_del()), place("7:117559591-117559593", "-"));
}

#[test]
fn an_indel_gets_the_citations_of_its_own_dbsnp_record_and_its_splicing_score() {
    for (body, asked, rsid, transcript) in
        [(BRCA1_DUP, brca1_dup(), "rs80357906", "NM_007294.4"), (CFTR_DEL, cftr_del(), "rs113993960", "NM_000492.4")]
    {
        let findings = read(200, body, &asked).expect("a valid answer");
        assert!(finding(&findings, "PubMed").text.starts_with(rsid), "{findings:?}");
        let splicing = finding(&findings, "SpliceAI");
        assert!(splicing.text.contains(transcript), "{}", splicing.text);
        assert!(!splicing.text.contains("amino acids"), "the position depends on where the repeat is cut");
        assert_eq!(splicing.measure, Some(Measure::Score { tool: Tool::SpliceAi, value: 0.0 }));
    }
}

#[test]
fn an_answer_or_a_dbsnp_record_for_another_indel_is_not_used() {
    let asked = cftr_del();
    assert!(read(200, BRCA1_DUP, &asked).is_err());
    for (right, wrong) in [("TCT/-", "TCT/A"), ("TCT/-", "TCA/-"), ("117559593", "117559594")] {
        assert!(read(200, &CFTR_DEL.replace(right, wrong), &asked).is_err(), "{wrong}");
    }
    let cited = |edit: fn(&mut serde_json::Value)| {
        let mut doc: serde_json::Value = serde_json::from_str(CFTR_DEL).unwrap();
        let records = doc[0]["colocated_variants"].as_array_mut().unwrap();
        edit(records.iter_mut().find(|record| record["id"] == "rs113993960").unwrap());
        let findings = read(200, &doc.to_string(), &asked).expect("a valid answer");
        findings.iter().any(|f| f.source.starts_with("PubMed"))
    };
    assert!(cited(|_| ()), "the record itself");
    assert!(!cited(|record| record["allele_string"] = "TCTT/TCTTCTT".into()), "the bases repeated once more");
    assert!(!cited(|record| record["allele_string"] = "TCTA/A".into()), "the genome has other bases");
    assert!(!cited(|record| record["end"] = 117559593.into()), "a shorter place than its bases");
    assert!(!cited(|record| record["start"] = 117559592.into()), "another start");
    assert!(!cited(|record| record["strand"] = (-1).into()), "bases of the other strand");
}

#[test]
fn a_dbsnp_record_that_also_lists_a_deletion_still_counts_for_one_base() {
    let body = RS1801133_A.replace("\"G/A/C\"", "\"G/A/-\"");
    assert_ne!(body, RS1801133_A);
    let findings = read(200, &body, &change("1", 11796321, "G", "A")).expect("a valid answer");
    assert!(finding(&findings, "PubMed").text.starts_with("rs1801133"));
}

#[test]
#[ignore = "calls the live Ensembl services"]
fn live_published_indels_give_their_citations_wherever_the_repeat_is_cut() {
    for hgvs in ["NC_000017.11:g.43057065dup", "NC_000017.11:g.43057063dup"] {
        let findings = lookup(&SmallChange::from_grch38(hgvs).unwrap()).expect("the services answer");
        assert!(finding(&findings, "PubMed").text.starts_with("rs80357906"), "{hgvs}: {findings:?}");
    }
}
