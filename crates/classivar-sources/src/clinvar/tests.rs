use super::*;

const VCV17677: &str = include_str!("../../tests/fixtures/clinvar-vcv000017677.xml");

fn variation() -> ClinVarVariation {
    parse_variation(VCV17677).unwrap().expect("the fixture is one variation")
}

fn scv<'a>(v: &'a ClinVarVariation, accession: &str) -> &'a ClinVarSubmission {
    v.submissions.iter().find(|s| s.accession == accession).expect(accession)
}

#[test]
fn each_germline_submission_is_read_with_its_lab_date_class_and_review_status() {
    let v = variation();
    assert_eq!(v.accession, "VCV000017677");
    assert_eq!(v.name, "NM_007294.4(BRCA1):c.5266dup (p.Gln1756fs)");
    assert_eq!(v.submissions.len(), 4);
    let lmm = scv(&v, "SCV000271320");
    assert!(lmm.submitter.starts_with("Laboratory for Molecular Medicine"));
    assert_eq!(lmm.last_evaluated.as_deref(), Some("2022-11-23"));
    assert_eq!(lmm.class, Some(Class::Pathogenic));
    assert_eq!(lmm.review_status, "criteria provided, single submitter");
}

#[test]
fn an_evaluation_date_from_before_2000_is_kept() {
    assert_eq!(super::last_evaluated("1994-10-07").as_deref(), Some("1994-10-07"));
    assert_eq!(super::last_evaluated("1994-13-07"), None);
}

#[test]
fn a_class_that_is_not_one_of_the_five_is_kept_as_text_only() {
    let v = variation();
    let gene_reviews = scv(&v, "SCV000086949");
    assert_eq!(gene_reviews.classification, "not provided");
    assert_eq!(gene_reviews.class, None);
    assert_eq!(gene_reviews.last_evaluated, None);
    assert_eq!(class_of("Pathogenic/Likely pathogenic"), None);
    assert_eq!(class_of("likely benign"), Some(Class::LikelyBenign));
}

#[test]
fn the_condition_uses_medgens_name_and_keeps_a_mondo_id_the_lab_gave() {
    let v = variation();
    let innsbruck = scv(&v, "SCV000212010").condition.clone().unwrap();
    assert_eq!(innsbruck.name, "Breast-ovarian cancer, familial, susceptibility to, 1");
    assert_eq!(innsbruck.mondo, None);
    let igm = scv(&v, "SCV007449512").condition.clone().unwrap();
    assert_eq!(igm.name, "Hereditary cancer-predisposing syndrome");
    assert_eq!(igm.mondo.as_deref(), Some("MONDO:0015356"));
    assert_eq!(igm.inheritance, Inheritance::Unknown, "never guessed");
}

#[test]
fn criteria_codes_in_a_comment_are_kept_as_the_labs_words() {
    let v = variation();
    // The lab wrote "ACMG/AMP Criteria applied: PS4, PVS1."
    assert_eq!(scv(&v, "SCV000271320").stated_criteria.as_deref(), Some("PS4, PVS1"));
    assert_eq!(scv(&v, "SCV000212010").stated_criteria, None);
    assert_eq!(stated_criteria("ps3_Supporting; PM2 and PM2, BP7."), Some("ps3_Supporting, PM2, BP7".into()));
    // Look-alikes are not codes.
    assert_eq!(stated_criteria("PM7, PS0, BP10, PVS2, PMS2, PS01, mPM2"), None);
}

#[test]
fn an_empty_answer_is_no_such_variation_and_other_text_is_an_error() {
    let empty = "<?xml version=\"1.0\"?>\n<ClinVarResult-Set><set/></ClinVarResult-Set>";
    assert_eq!(parse_variation(empty).unwrap(), None);
    assert!(matches!(parse_variation("<html>busy</html>"), Err(SourceError::Unexpected(_))));
    assert!(matches!(parse_variation("not xml"), Err(SourceError::Unexpected(_))));
}

#[test]
fn brca1_fixture_retains_relevant_narratives_and_valid_pubmed_ids() {
    let v = variation();
    let innsbruck = scv(&v, "SCV000212010");
    assert_eq!(innsbruck.narrative, "", "study-description duplicate is not a classification/evidence comment");
    assert!(innsbruck.pubmed_ids.is_empty());

    let lmm = scv(&v, "SCV000271320");
    assert!(lmm.narrative.starts_with("The p.Gln1756ProfsX74 variant in BRCA1"));
    assert!(lmm.narrative.ends_with("ACMG/AMP Criteria applied: PS4, PVS1."));
    assert_eq!(lmm.pubmed_ids, ["22185575", "9042909"]);

    let igm = scv(&v, "SCV007449512");
    assert!(igm.narrative.starts_with("This variant is predicted to result in loss of function"));
    assert_eq!(igm.stated_criteria.as_deref(), Some("PVS1_Strong, PS3, PS4"));
    assert_eq!(igm.pubmed_ids, ["18431737", "20104584", "14729053", "23867111", "9042909", "22185575", "22430266"]);

    let gene_reviews = scv(&v, "SCV000086949");
    assert_eq!(
        gene_reviews.narrative,
        "Founder variant in Ashkenazi Jews; accounts for 26% of pathogenic variants in this population"
    );
    assert_eq!(gene_reviews.pubmed_ids, ["11466700", "11896095", "12402332", "17591843", "30152102"]);
}

#[test]
fn relevant_evidence_comments_and_comment_pmids_keep_out_boilerplate_and_malformed_ids() {
    let xml = r#"<?xml version='1.0' encoding='utf-8'?>
<ClinVarResult-Set>
  <VariationArchive Accession="VCV000000001" VariationName="NM_007294.4:c.1A>G">
    <ClassifiedRecord><ClinicalAssertionList>
      <ClinicalAssertion ID="1">
        <ClinVarAccession Accession="SCV000000001" SubmitterName="Example Lab"/>
        <Classification DateLastEvaluated="2025-01-02">
          <ReviewStatus>criteria provided, single submitter</ReviewStatus>
          <GermlineClassification>Pathogenic</GermlineClassification>
          <Citation><ID Source="PubMed">  12345678 </ID></Citation>
          <Citation><ID Source="PubMed">00123</ID></Citation>
          <Citation><ID Source="PubMed">not-a-pmid</ID></Citation>
          <Citation><ID Source="PubMed">0</ID></Citation>
          <Citation><ID Source="PubMed">123456789012345</ID></Citation>
          <Citation><ID Source="BookShelf">NBK999</ID></Citation>
          <Comment Type="public">Functional assay reduced activity (PMID: 23456789, 34567890; ClinVar ID 17677).</Comment>
          <Comment Type="private">Internal lab note should not be exposed.</Comment>
        </Classification>
        <ObservedIn>
          <Method><Comment>Sequencing covered all coding exons.</Comment><Citation><ID Source="PubMed">99999999</ID></Citation></Method>
          <ObservedData><Comment>Segregated in 4 affected relatives.</Comment></ObservedData>
        </ObservedIn>
        <TraitSet Type="Disease"><Trait Type="Disease"><Comment>Trait note</Comment></Trait></TraitSet>
      </ClinicalAssertion>
    </ClinicalAssertionList></ClassifiedRecord>
  </VariationArchive>
</ClinVarResult-Set>"#;
    let v = parse_variation(xml).unwrap().unwrap();
    let s = &v.submissions[0];
    assert_eq!(
        s.narrative,
        "Functional assay reduced activity (PMID: 23456789, 34567890; ClinVar ID 17677). Segregated in 4 affected relatives."
    );
    assert_eq!(s.pubmed_ids, ["12345678", "23456789", "34567890"]);
}

#[test]
fn overlong_clinvar_narrative_and_excess_pubmed_ids_are_bounded_with_visible_truncation() {
    let long_body = "evidence ".repeat(400);
    let citations: String =
        (1..=30).map(|i| format!(r#"<Citation><ID Source="PubMed">{}</ID></Citation>"#, 10_000_000 + i)).collect();
    let xml = format!(
        r#"<?xml version='1.0' encoding='utf-8'?>
<ClinVarResult-Set>
  <VariationArchive Accession="VCV000000002" VariationName="test">
    <ClassifiedRecord><ClinicalAssertionList>
      <ClinicalAssertion ID="2">
        <ClinVarAccession Accession="SCV000000002" SubmitterName="Example Lab"/>
        <Classification DateLastEvaluated="2025-01-02">
          <ReviewStatus>criteria provided, single submitter</ReviewStatus>
          <GermlineClassification>Likely pathogenic</GermlineClassification>
          {citations}
          <Comment>{long_body}ACMG/AMP Criteria applied: PS3, PM2.</Comment>
        </Classification>
      </ClinicalAssertion>
    </ClinicalAssertionList></ClassifiedRecord>
  </VariationArchive>
</ClinVarResult-Set>"#
    );
    let v = parse_variation(&xml).unwrap().unwrap();
    let s = &v.submissions[0];
    assert!(s.narrative.chars().count() <= classivar_core::case::MAX_NARRATIVE_CHARS);
    assert!(s.narrative.ends_with('…'), "truncated narrative must end with ellipsis: {}", s.narrative);
    assert_eq!(s.stated_criteria.as_deref(), Some("PS3, PM2"), "codes at the end are still parsed before truncation");
    assert_eq!(s.pubmed_ids.len(), classivar_core::case::MAX_PUBMED_IDS);
}

#[test]
#[ignore = "calls the live ClinVar service"]
fn live_a_known_variation_has_submissions_and_an_unknown_one_is_none() {
    let v = lookup_variation(17677).unwrap().value.expect("VCV000017677 exists");
    assert_eq!(v.accession, "VCV000017677");
    assert!(v.submissions.len() > 50);
    assert!(lookup_variation(999_999_999).unwrap().value.is_none());
}

#[test]
fn damaged_answers_are_refused_or_read_without_a_panic() {
    crate::damaged::survives(VCV17677, |body| parse_variation(body).is_ok());
}
