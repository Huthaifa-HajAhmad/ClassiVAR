use super::*;
use crate::assess::AssessError;
use crate::condition::Inheritance;
use crate::model::Strength::*;
use crate::variant::VariantIdentity;

fn rules() -> &'static RuleSet {
    RuleSet::builtin().expect("the built-in rules are valid")
}

#[test]
fn review_decisions_and_unknown_facts_survive_reopening() {
    let mut json = serde_json::to_value(sample()).unwrap();
    json["review"] = serde_json::json!({
        "decisions": {"BS1": "deferred", "BA1": "does_not_apply", "OTHER1": "deferred"},
        "facts": {"consequence": "unknown", "other-rule-fact": "other"}
    });
    let opened = CaseFile::from_json(&json.to_string(), rules()).unwrap();
    let saved = serde_json::to_value(&opened).unwrap();
    assert_eq!(saved["review"], json["review"]);
    assert_eq!(opened.today, sample().today);
    assert_eq!(CaseFile::from_json(&opened.to_json(), rules()).unwrap(), opened);
}

#[test]
fn decisions_for_criteria_these_rules_lack_are_set_aside_not_counted() {
    let mut review = super::CaseReview::default();
    review.decisions.insert("BS1".into(), super::ReviewDecision::Deferred);
    review.decisions.insert("OTHER1".into(), super::ReviewDecision::DoesNotApply);
    review.facts.insert("other-rule-fact".into(), "unknown".into());
    assert_eq!(review.set_aside(rules()), vec!["OTHER1", "other-rule-fact"]);
}

#[test]
fn the_chosen_prediction_tool_is_saved_and_named_when_the_rules_do_not_have_it() {
    let mut case = sample();
    assert!(!case.to_json().contains("prediction_tool"), "no choice is not written as an answer");
    case.review.prediction_tool = Some("revel".into());
    assert!(!case.review.is_empty(), "a case that holds only this choice still saves it");
    assert_eq!(CaseFile::from_json(&case.to_json(), rules()).unwrap(), case);
    assert!(case.review.set_aside(rules()).is_empty());
    case.review.prediction_tool = Some("tool-of-other-rules".into());
    assert_eq!(case.review.set_aside(rules()), vec!["tool-of-other-rules"]);
    for damaged in [" ".to_string(), "x".repeat(super::MAX_REVIEW_NAME_CHARS + 1)] {
        case.review.prediction_tool = Some(damaged);
        assert!(case.check(rules()).is_err());
    }
}

#[test]
fn review_cannot_exclude_or_defer_counted_evidence() {
    for decision in ["does_not_apply", "deferred"] {
        let mut json = serde_json::to_value(sample()).unwrap();
        json["review"] = serde_json::json!({"decisions": {"PM2": decision}});
        assert!(CaseFile::from_json(&json.to_string(), rules()).is_err());
    }
}

#[test]
fn invalid_case_metadata_dates_ids_gene_and_unknown_fields_are_refused() {
    let mut case = sample();
    case.saved_on = "not-a-date".into();
    assert!(case.check(rules()).is_err(), "saved_on must be a real calendar date");
    case = sample();
    case.gene = "Not A Gene!".into();
    assert!(case.check(rules()).is_err(), "a saved gene must have the gene-symbol shape");
    case = sample();
    case.rule_set.id = "x".repeat(1000);
    assert!(case.check(rules()).is_err(), "rule references are bounded");
    case = sample();
    case.format = CASE_FORMAT + 1;
    assert!(case.check(rules()).is_err(), "check validates the case format too");
    case = sample();
    case.condition =
        Some(Condition { name: "x".into(), mondo: Some(String::new()), inheritance: Inheritance::Unknown });
    assert!(case.check(rules()).is_err(), "an empty MONDO id is not an id");

    let mut json = serde_json::to_value(sample()).unwrap();
    json["unknown"] = serde_json::json!(true);
    assert!(CaseFile::from_json(&json.to_string(), rules()).is_err(), "unknown case fields are refused");
}

#[test]
fn every_earlier_layout_opens_and_is_written_as_the_current_one() {
    for format in 1..=CASE_FORMAT {
        let mut json = serde_json::to_value(sample()).unwrap();
        json["format"] = format.into();
        let case = CaseFile::from_json(&json.to_string(), rules()).unwrap();
        assert_eq!(case.format, CASE_FORMAT, "layout {format}");
    }
}

/// A program that knows layout 2 has no rule fingerprint and refuses it with a technical
/// message. It only says "newer ClassiVAR" when the layout number is one it does not know.
#[test]
fn a_file_with_a_rule_fingerprint_has_a_layout_number_that_older_programs_do_not_know() {
    let json = serde_json::to_value(sample()).unwrap();
    assert!(json["rule_set"]["sha256"].is_string());
    assert!(json["format"].as_u64().unwrap() > 2);
}

#[test]
fn applied_guide_fields_are_bounded() {
    let mut case = sample();
    case.today.push(Applied {
        code: "PVS1".into(),
        strength: VeryStrong,
        situation: Some("x".repeat(10_000)),
        gene_level: Some("y".repeat(10_000)),
        reason: None,
    });
    assert!(case.check(rules()).is_err(), "guide ids cannot be unbounded strings");
}

#[test]
fn record_source_dates_and_accession_are_validated_and_bounded() {
    let mut case = sample();
    case.records[0].source = Some(RecordSource {
        accession: "SCV1".into(),
        review_status: "review status".into(),
        last_evaluated: Some("not-a-date".into()),
        stated_criteria: None,
        narrative: String::new(),
        pubmed_ids: Vec::new(),
        imported_on: "not-a-date".into(),
    });
    assert!(case.check(rules()).is_err(), "invalid source dates are not silently retained");
    case.records[0].source.as_mut().unwrap().last_evaluated = Some("2024-01-01".into());
    case.records[0].source.as_mut().unwrap().imported_on = "2024-01-01".into();
    case.records[0].source.as_mut().unwrap().accession = "x".repeat(MAX_SOURCE_CHARS + 1);
    assert!(case.check(rules()).is_err(), "source accession is bounded");
}

#[test]
fn record_source_narrative_and_pubmed_ids_survive_reopen_and_old_saves_default() {
    let case = full_sample();
    let json = case.to_json();
    let reopened = CaseFile::from_json(&json, rules()).unwrap();
    assert_eq!(reopened, case);

    let mut legacy: serde_json::Value = serde_json::from_str(&json).unwrap();
    let source_obj = legacy["records"][0]["source"].as_object_mut().unwrap();
    source_obj.remove("narrative");
    source_obj.remove("pubmed_ids");
    let opened_legacy = CaseFile::from_json(&legacy.to_string(), rules()).unwrap();
    let legacy_source = opened_legacy.records[0].source.as_ref().unwrap();
    assert_eq!(legacy_source.narrative, "");
    assert!(legacy_source.pubmed_ids.is_empty());
}

#[test]
fn record_source_rejects_overlong_narrative_and_malformed_or_excess_pubmed_ids() {
    let mut case = full_sample();
    case.records[0].source.as_mut().unwrap().narrative = "x".repeat(MAX_NARRATIVE_CHARS + 1);
    assert!(matches!(CaseFile::from_json(&case.to_json(), rules()), Err(CaseError::TooLong { .. })));

    let mut case = full_sample();
    case.records[0].source.as_mut().unwrap().pubmed_ids =
        (0..=MAX_PUBMED_IDS).map(|i| format!("{}", 10_000_000 + i)).collect();
    assert!(matches!(CaseFile::from_json(&case.to_json(), rules()), Err(CaseError::BadField(_))));

    for bad_pmid in ["", "0", "01234", "abc", " 9042909", "1234567890123"] {
        let mut case = full_sample();
        case.records[0].source.as_mut().unwrap().pubmed_ids = vec![bad_pmid.into()];
        assert!(CaseFile::from_json(&case.to_json(), rules()).is_err(), "{bad_pmid:?} must be refused");
    }
}

#[test]
fn clinvar_narrative_and_code_mentions_stay_separate_from_scored_decisions() {
    let mut case = full_sample();
    case.today.clear();
    case.records[0].criteria.clear();
    let source = case.records[0].source.as_mut().unwrap();
    source.stated_criteria = Some("PVS1, PS4".into());
    source.narrative = "ACMG/AMP Criteria applied: PVS1, PS4.".into();
    let opened = CaseFile::from_json(&case.to_json(), rules()).unwrap();
    assert!(opened.today.is_empty());
    assert!(opened.records[0].criteria.is_empty());
    assert!(rules().assess(&opened.today).unwrap().class().is_none());
}

#[test]
fn record_count_is_checked_before_parsing_records() {
    let mut json = serde_json::to_value(sample()).unwrap();
    json["records"] = serde_json::json!(vec![serde_json::json!(null); MAX_RECORDS + 1]);
    assert!(matches!(CaseFile::from_json(&json.to_string(), rules()), Err(CaseError::TooManyRecords(_))));
}

#[test]
fn review_refuses_empty_or_overlong_names_and_answers() {
    for (key, value) in [
        ("".to_string(), "unknown".to_string()),
        ("x".repeat(super::MAX_REVIEW_NAME_CHARS + 1), "unknown".to_string()),
        ("consequence".into(), "x".repeat(super::MAX_REVIEW_ANSWER_CHARS + 1)),
    ] {
        let mut json = serde_json::to_value(sample()).unwrap();
        json["review"] = serde_json::json!({"facts": {key: value}});
        assert!(CaseFile::from_json(&json.to_string(), rules()).is_err());
    }
}

fn applied(code: &str, strength: crate::model::Strength) -> Applied {
    Applied::new(code, strength)
}

fn sample() -> CaseFile {
    CaseFile {
        comparison_record: None,
        review: Default::default(),
        format: CASE_FORMAT,
        app_version: "0.1.0".into(),
        saved_on: "2026-11-04".into(),
        rule_set: rules().reference(),
        variant: "NM_007294.4:c.5266dup".into(),
        gene: "BRCA1".into(),
        gene_decision: GeneDecision::Established,
        today: vec![applied("PM2", Supporting), applied("PP3", Supporting)],
        records: vec![
            SavedRecord {
                label: "Lab A".into(),
                year: crate::ReportDate::year(2019),
                class: Some(Class::Vus),
                reported_tier: Some("VUS-low".into()),
                condition: None,
                source: None,
                criteria: vec![applied("PM2", Moderate)],
            },
            SavedRecord {
                label: "Lab B".into(),
                year: crate::ReportDate::year(2022),
                class: None,
                reported_tier: None,
                condition: None,
                source: None,
                criteria: vec![],
            },
        ],
        identity: None,
        condition: None,
    }
}

fn hboc() -> Condition {
    Condition {
        name: "Hereditary breast ovarian cancer syndrome".into(),
        mondo: Some("MONDO:0003582".into()),
        inheritance: Inheritance::AutosomalDominant,
    }
}

fn checked_identity() -> VariantIdentity {
    VariantIdentity {
        allele_id: Some("CA003404".into()),
        grch38: Some("NC_000017.11:g.43057065dup".into()),
        grch37: Some("NC_000017.10:g.41209082dup".into()),
        mane_select: Some("NM_007294.4:c.5266dup".into()),
        coding: Vec::new(),
        protein: Some("NP_009225.1:p.Gln1756ProfsTer?".into()),
        gene: Some("BRCA1".into()),
        clinvar_variation: Some(17677),
        dbsnp: Some(80357906),
        checked_with: "ClinGen Allele Registry".into(),
        checked_on: "2026-11-21".into(),
    }
}

/// A case that uses every field added in layout 1 after its first release.
fn full_sample() -> CaseFile {
    let mut case = sample();
    case.identity = Some(checked_identity());
    case.condition = Some(hboc());
    case.records[0].condition = Some(Condition { inheritance: Inheritance::Unknown, ..hboc() });
    case.records[0].source = Some(RecordSource {
        accession: "SCV000145419".into(),
        review_status: "criteria provided, single submitter".into(),
        last_evaluated: Some("2019-03-01".into()),
        stated_criteria: Some("PP5, PS4_moderate, PVS1".into()),
        narrative: "Reported in multiple affected probands (PMID: 9042909).".into(),
        pubmed_ids: vec!["9042909".into()],
        imported_on: "2026-11-21".into(),
    });
    case
}

#[test]
fn legacy_imports_recover_the_evaluation_date_and_keep_an_unknown_date() {
    let mut case = full_sample();
    case.format = 1;
    let open = |case: &CaseFile| CaseFile::from_json(&case.to_json(), rules()).unwrap();
    assert_eq!(open(&case).records[0].year.to_string(), "2019-03-01");
    case.records[0].source.as_mut().unwrap().last_evaluated = None;
    case.records[0].year = crate::ReportDate::year(2026);
    let migrated = open(&case);
    assert_eq!(migrated.records[0].year.known_year(), None);
    assert_eq!(open(&migrated), migrated);
    case.records[0].year = crate::ReportDate::year(2018);
    assert_eq!(open(&case).records[0].year.known_year(), Some(2018));
}

#[test]
fn the_identity_the_condition_and_where_a_record_came_from_survive_saving() {
    let case = full_sample();
    assert_eq!(CaseFile::from_json(&case.to_json(), rules()).unwrap(), case);
}

#[test]
fn a_file_written_before_identities_and_conditions_existed_still_opens() {
    let json = sample().to_json();
    let mut value: serde_json::Value = serde_json::from_str(&json).unwrap();
    let object = value.as_object_mut().unwrap();
    object.remove("identity");
    object.remove("condition");
    for record in object["records"].as_array_mut().unwrap() {
        record.as_object_mut().unwrap().remove("condition");
        record.as_object_mut().unwrap().remove("source");
    }
    let back = CaseFile::from_json(&value.to_string(), rules()).unwrap();
    assert_eq!(back, sample());
}

#[test]
fn a_damaged_identity_is_refused_and_the_message_names_the_real_problem() {
    let refused = |field: &str, value: serde_json::Value| {
        let mut file: serde_json::Value = serde_json::from_str(&full_sample().to_json()).unwrap();
        file["identity"][field] = value;
        CaseFile::from_json(&file.to_string(), rules()).unwrap_err().to_string()
    };
    assert!(refused("checked_on", "2026-02-30".into()).contains("the date the variant was checked"));
    // A field this version does not know would be lost on the next save, so it is not dropped silently.
    assert!(refused("mane_plus_clinical", "NM_000000.1:c.1A>G".into()).contains("mane_plus_clinical"));
    let mut case = full_sample();
    case.gene = "not a gene!".into();
    let message = CaseFile::from_json(&case.to_json(), rules()).unwrap_err().to_string();
    assert!(message.contains("gene name") && !message.contains("review answers"), "{message}");
}

#[test]
fn long_identity_condition_or_source_text_is_refused_by_name() {
    let refused = |case: CaseFile| CaseFile::from_json(&case.to_json(), rules()).unwrap_err().to_string();
    let mut case = full_sample();
    case.condition.as_mut().unwrap().name = "c".repeat(crate::MAX_CONDITION_CHARS + 1);
    assert!(refused(case).contains("condition"));
    let mut case = full_sample();
    case.identity.as_mut().unwrap().mane_select = Some("c".repeat(crate::variant::MAX_IDENTITY_CHARS + 1));
    assert!(refused(case).contains("MANE Select"));
    let mut case = full_sample();
    case.records[0].source.as_mut().unwrap().stated_criteria = Some("P".repeat(301));
    assert!(refused(case).contains("Lab A"));
}

#[test]
fn too_many_coding_names_are_refused_with_their_own_message() {
    let mut case = full_sample();
    case.identity.as_mut().unwrap().coding = (0..5).map(|i| format!("NM_00000{i}.1:c.1A>G")).collect();
    let message = CaseFile::from_json(&case.to_json(), rules()).unwrap_err().to_string();
    assert!(message.contains("5 RefSeq coding names") && message.contains("at most 4"), "{message}");
}

#[test]
fn check_refuses_a_case_that_would_not_open_again_so_saving_can_refuse_it() {
    assert!(full_sample().check(rules()).is_ok());
    let mut case = full_sample();
    case.records[0].source.as_mut().unwrap().stated_criteria = Some("P".repeat(MAX_SOURCE_CHARS + 1));
    assert!(case.check(rules()).unwrap_err().to_string().contains("Lab A"));
}

#[test]
fn a_case_survives_saving_and_opening() {
    let case = sample();
    let back = CaseFile::from_json(&case.to_json(), rules()).unwrap();
    assert_eq!(back, case);
    assert_eq!(back.rule_match(rules()), RuleMatch::Same);
}

#[test]
fn reopening_preserves_assessments_for_today_and_earlier_records() {
    let case = sample();
    let back = CaseFile::from_json(&case.to_json(), rules()).unwrap();
    assert_eq!(rules().assess(&case.today).unwrap(), rules().assess(&back.today).unwrap());
    for (before, after) in case.records.iter().zip(&back.records) {
        assert_eq!(
            rules().assess_as(&before.criteria, Counting::AsRecorded).unwrap(),
            rules().assess_as(&after.criteria, Counting::AsRecorded).unwrap()
        );
    }
}

#[test]
fn reasons_use_a_character_limit_in_today_and_earlier_records() {
    for earlier_record in [false, true] {
        for length in [crate::MAX_REASON_CHARS, crate::MAX_REASON_CHARS + 1] {
            let mut case = sample();
            let item = Applied::new("PM2", Moderate).with_reason("é".repeat(length));
            if earlier_record {
                case.records[0].criteria = vec![item];
            } else {
                case.today = vec![item];
            }
            let result = CaseFile::from_json(&case.to_json(), rules());
            if length == crate::MAX_REASON_CHARS {
                assert_eq!(result.unwrap(), case);
            } else {
                let expected_place = if earlier_record { "The record 'Lab A'" } else { "Today's evidence" };
                assert!(matches!(result,
                    Err(CaseError::BadEvidence { place, error: AssessError::BadReason { code } })
                    if place == expected_place && code == "PM2"
                ));
            }
        }
    }
}

#[test]
fn files_saved_before_reasons_existed_still_open() {
    let case = sample();
    let mut json = serde_json::to_value(&case).unwrap();
    for item in json["today"].as_array_mut().unwrap() {
        item.as_object_mut().unwrap().remove("reason");
    }
    for record in json["records"].as_array_mut().unwrap() {
        for item in record["criteria"].as_array_mut().unwrap() {
            item.as_object_mut().unwrap().remove("reason");
        }
    }
    assert_eq!(CaseFile::from_json(&json.to_string(), rules()).unwrap(), case);
}

#[test]
fn the_reason_for_a_strength_is_saved_and_an_empty_one_is_refused() {
    let mut case = sample();
    case.today[0] = Applied::new("PM2", Moderate).with_reason("Absent from 40,000 controls in this population");
    let json = case.to_json();
    assert!(json.contains("\"reason\": \"Absent from 40,000 controls in this population\""));
    assert_eq!(CaseFile::from_json(&json, rules()).unwrap(), case);

    case.today[0] = Applied::new("PM2", Moderate).with_reason("   ");
    assert!(matches!(CaseFile::from_json(&case.to_json(), rules()), Err(CaseError::BadEvidence { .. })));
}

#[test]
fn a_file_written_before_tiers_existed_can_still_be_opened() {
    let json =
        sample().to_json().replace("\"reported_tier\": \"VUS-low\",", "").replace("\"reported_tier\": null,", "");
    assert!(!json.contains("reported_tier"));
    let back = CaseFile::from_json(&json, rules()).unwrap();
    assert_eq!(back.records[0].reported_tier, None);
}

#[test]
fn the_file_is_readable_text_with_plain_names() {
    let json = sample().to_json();
    assert!(json.contains("\"gene_decision\": \"established\""));
    assert!(json.contains("\"class\": \"vus\""));
    assert!(json.contains("\"strength\": \"supporting\""));
    assert!(!json.contains("total_points"), "results are not saved, they are worked out again");
}

#[test]
fn a_file_from_a_newer_layout_is_refused() {
    let json =
        sample().to_json().replace(&format!("\"format\": {CASE_FORMAT}"), &format!("\"format\": {}", CASE_FORMAT + 1));
    assert!(
        matches!(CaseFile::from_json(&json, rules()), Err(CaseError::UnknownFormat(format)) if format == CASE_FORMAT + 1)
    );
}

#[test]
fn an_unknown_layout_is_reported_before_field_or_evidence_errors() {
    let mut case = sample();
    case.variant = "x".repeat(1000);
    case.records[0].criteria = vec![applied("PS1", crate::model::Strength::StandAlone)];
    let json =
        case.to_json().replace(&format!("\"format\": {CASE_FORMAT}"), &format!("\"format\": {}", CASE_FORMAT + 1));
    assert!(
        matches!(CaseFile::from_json(&json, rules()), Err(CaseError::UnknownFormat(format)) if format == CASE_FORMAT + 1)
    );
}

#[test]
fn fields_the_app_cannot_wipe_are_refused() {
    let mut case = sample();
    case.variant = "x".repeat(301);
    let error = CaseFile::from_json(&case.to_json(), rules()).unwrap_err();
    assert!(matches!(&error, CaseError::TooLong { place, max: 300 } if place.contains("variant")), "{error}");

    let mut case = sample();
    case.records[0].label = "a".repeat(61);
    assert!(matches!(CaseFile::from_json(&case.to_json(), rules()), Err(CaseError::TooLong { .. })));

    let mut case = sample();
    case.records[0].reported_tier = Some("t".repeat(41));
    assert!(matches!(CaseFile::from_json(&case.to_json(), rules()), Err(CaseError::TooLong { .. })));
}

#[test]
fn a_case_at_the_field_limits_still_opens() {
    let mut case = sample();
    case.variant = "x".repeat(300);
    case.records[0].label = "a".repeat(60);
    assert!(CaseFile::from_json(&case.to_json(), rules()).is_ok());
}

#[test]
fn a_file_with_too_many_records_is_refused() {
    let padding =
        SavedRecord { label: "Lab".into(), year: crate::ReportDate::year(2020), ..sample().records[1].clone() };
    let mut case = sample();
    case.records = vec![padding; MAX_RECORDS + 1];
    assert!(matches!(CaseFile::from_json(&case.to_json(), rules()), Err(CaseError::TooManyRecords(31))));
}

#[test]
fn a_report_date_from_before_2000_opens_unchanged() {
    for saved in ["1995", "\"1995-06-30\""] {
        let mut json: serde_json::Value = serde_json::from_str(&sample().to_json()).unwrap();
        json["records"][0]["year"] = serde_json::from_str(saved).unwrap();
        let opened = CaseFile::from_json(&json.to_string(), rules()).unwrap();
        assert_eq!(serde_json::to_string(&opened.records[0].year).unwrap(), saved);
    }
}

#[test]
fn a_report_year_outside_the_accepted_range_is_refused_not_changed() {
    for year in [crate::MIN_YEAR - 1, crate::MAX_YEAR + 1] {
        let mut json: serde_json::Value = serde_json::from_str(&sample().to_json()).unwrap();
        json["records"][0]["year"] = year.into();
        let error = CaseFile::from_json(&json.to_string(), rules()).unwrap_err().to_string();
        assert!(error.contains(&year.to_string()), "{error}");
    }
}

#[test]
fn text_that_is_not_a_case_is_refused() {
    assert!(matches!(CaseFile::from_json("<html></html>", rules()), Err(CaseError::Parse(_))));
    assert!(matches!(CaseFile::from_json("{}", rules()), Err(CaseError::Parse(_))));
}

#[test]
fn evidence_the_rules_do_not_accept_is_refused_with_its_place() {
    let mut case = sample();
    case.today.push(applied("ZZ9", Strong));
    let error = CaseFile::from_json(&case.to_json(), rules()).unwrap_err();
    assert!(matches!(&error, CaseError::BadEvidence { place, .. } if place.contains("Today")));

    let mut case = sample();
    case.records[0].criteria.push(applied("PM2", Moderate));
    let error = CaseFile::from_json(&case.to_json(), rules()).unwrap_err();
    assert!(
        matches!(&error, CaseError::BadEvidence { place, error: AssessError::DuplicateCriterion(_) } if place.contains("Lab A"))
    );
}

#[test]
fn an_old_case_with_a_since_capped_strength_still_opens() {
    let mut case = sample();
    case.records[0].criteria = vec![applied("PP3", VeryStrong)];
    assert!(CaseFile::from_json(&case.to_json(), rules()).is_ok());
    // A case saved before the cap may also have it in the curator's own block.
    // It opens; the screen lowers it to today's limit and says so.
    case.today = vec![applied("PP3", VeryStrong)];
    assert!(CaseFile::from_json(&case.to_json(), rules()).is_ok());
}

#[test]
fn a_guided_criterion_round_trips_with_its_situation() {
    let mut case = sample();
    let situation =
        rules().criterion("PVS1").unwrap().situation_for(Supporting).expect("PVS1 has a Supporting guide").to_string();
    case.today = vec![Applied::guided("PVS1", Supporting, situation.clone())];
    let opened = CaseFile::from_json(&case.to_json(), rules()).unwrap();
    assert_eq!(opened.today[0].situation.as_deref(), Some(situation.as_str()));
}

#[test]
fn an_old_case_with_pvs1_but_no_situation_still_opens() {
    // Cases saved before the guide existed are read as they were made; the
    // screen fills in the matching situation before it scores them.
    let mut case = sample();
    case.today = vec![Applied::new("PVS1", VeryStrong)];
    assert!(CaseFile::from_json(&case.to_json(), rules()).is_ok());
}

#[test]
fn a_case_saved_with_other_rules_says_so() {
    let mut case = sample();
    case.rule_set.version = "0.0.1".into();
    assert_eq!(case.rule_match(rules()), RuleMatch::OtherVersion);
    assert!(case.rule_set.note(&rules().reference()).unwrap().contains("v0.0.1"));
}

#[test]
fn a_changed_rule_file_with_the_same_version_is_noticed() {
    let text = include_str!("../../../../rules/acmg-amp-points.toml");
    let changed = text.replacen("likely_pathogenic = 6", "likely_pathogenic = 5", 1);
    assert_ne!(text, changed, "the rule file still has the limit this test changes");
    let other = RuleSet::parse(&changed).unwrap();
    let case = CaseFile::from_json(&sample().to_json(), &other).unwrap();
    assert_eq!(case.rule_match(&other), RuleMatch::ContentDiffers);
    assert!(case.rule_set.note(&other.reference()).unwrap().contains("not identical"));
}

#[test]
fn a_case_without_a_fingerprint_opens_and_says_it_is_unknown() {
    let mut case = sample();
    case.rule_set.sha256 = None;
    let text = case.to_json();
    assert!(!text.contains("sha256"), "an absent fingerprint is not written");
    let opened = CaseFile::from_json(&text, rules()).unwrap();
    assert_eq!(opened.rule_match(rules()), RuleMatch::Unproven);
    assert!(opened.rule_set.note(&rules().reference()).unwrap().contains("fingerprint unknown"));
}

#[test]
fn a_damaged_fingerprint_is_refused() {
    let good = rules().reference().sha256.unwrap();
    for bad in ["", "abc", &good.to_uppercase(), &good.replacen(|_: char| true, "g", 1)] {
        let mut case = sample();
        case.rule_set.sha256 = Some(bad.to_string());
        let error = CaseFile::from_json(&case.to_json(), rules()).unwrap_err();
        assert!(error.to_string().contains("fingerprint"), "{bad}: {error}");
    }
}

#[test]
fn observations_survive_without_counting_or_naming_a_criterion() {
    let mut case = sample();
    case.today.clear();
    let mut value = serde_json::to_value(&case).unwrap();
    value["review"] = serde_json::json!({"observations":[{
        "source":"PMID 9042909", "finding":"BRCA1 c.5266dup", "reason":"",
        "origin":"documented","verified":false,"codes":[],"report":null
    }]});
    let loaded = CaseFile::from_json(&value.to_string(), rules()).unwrap();
    assert!(loaded.today.is_empty());
    assert!(!loaded.review.is_empty());
    assert_eq!(serde_json::to_value(&loaded).unwrap()["review"]["observations"], value["review"]["observations"]);
    for (key, invalid) in [
        ("finding", serde_json::json!("a".repeat(2001))),
        ("report", serde_json::json!(300)),
        ("codes", serde_json::json!([" "])),
        ("origin", serde_json::json!("presumed")),
    ] {
        let mut bad = value.clone();
        bad["review"]["observations"][0][key] = invalid;
        assert!(CaseFile::from_json(&bad.to_string(), rules()).is_err(), "{key}");
    }
}
