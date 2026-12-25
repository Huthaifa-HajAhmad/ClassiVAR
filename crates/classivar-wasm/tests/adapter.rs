//! Contract and safety tests for the `classivar-wasm` adapter.

use std::collections::{BTreeMap, BTreeSet};

use classivar_core::benchmark::{Evaluation, PanelClassification, parse_met, parse_snapshot};
use classivar_core::case::{CaseReview, Observation, Origin, ReviewDecision};
use classivar_core::variant::VariantIdentity;
use classivar_core::{
    Applied, CASE_FORMAT, CaseFile, Class, Condition, Counting, GeneDecision, Inheritance, RecordSource, ReportDate,
    RuleSet, SavedRecord, Strength,
};
use classivar_wasm::dto::{AssessmentDto, CriterionDto, ErepoRowDto};
use classivar_wasm::engine;

const EREPO_SNAPSHOT: &str = include_str!("../../classivar-core/tests/data/erepo-2026-11-21.tsv");

fn rules() -> &'static RuleSet {
    RuleSet::builtin().expect("built-in rules are valid")
}

fn empty_case() -> CaseFile {
    let json = engine::new_case("2026-12-21").expect("new_case succeeds");
    serde_json::from_str(&json).expect("valid CaseFile JSON")
}

fn assess(case: &CaseFile) -> AssessmentDto {
    let json = engine::assess_case(&case.to_json()).expect("assess_case succeeds");
    serde_json::from_str(&json).expect("valid AssessmentDto JSON")
}

fn sample_condition() -> Condition {
    Condition {
        name: "RYR1-related myopathy".into(),
        mondo: Some("MONDO:0100150".into()),
        inheritance: Inheritance::AutosomalDominant,
    }
}

fn sample_identity(allele_id: &str) -> VariantIdentity {
    VariantIdentity {
        allele_id: Some(allele_id.into()),
        grch38: Some("NC_000019.10:g.38500636C>T".into()),
        grch37: Some("NC_000019.9:g.38991276C>T".into()),
        mane_select: Some("NM_000540.3:c.7354C>T".into()),
        coding: vec![],
        protein: Some("NP_000531.2:p.Arg2452Trp".into()),
        gene: Some("RYR1".into()),
        clinvar_variation: Some(65979),
        dbsnp: Some(118192172),
        checked_with: "ClinGen Allele Registry".into(),
        checked_on: "2026-12-21".into(),
    }
}

fn full_case() -> CaseFile {
    let review = CaseReview {
        decisions: BTreeMap::from([
            ("BS1".to_string(), ReviewDecision::Deferred),
            ("OTHER_RULE_CODE".to_string(), ReviewDecision::DoesNotApply),
        ]),
        observations: vec![Observation {
            source: "ClinVar SCV000145419".into(),
            finding: "Published expert panel classification".into(),
            reason: "Checked against primary paper".into(),
            origin: Origin::Documented,
            verified: true,
            codes: BTreeSet::from(["PS3".to_string()]),
            report: Some(0),
        }],
        facts: BTreeMap::from([("consequence".to_string(), "unknown".to_string())]),
        prediction_tool: Some("revel".into()),
    };
    CaseFile {
        format: CASE_FORMAT,
        app_version: "1.0.0".into(),
        saved_on: "2026-12-21".into(),
        rule_set: rules().reference(),
        variant: "NM_000540.3(RYR1):c.7354C>T".into(),
        gene: "RYR1".into(),
        gene_decision: GeneDecision::Established,
        today: vec![Applied::new("PS3", Strength::Moderate).with_reason("Calibrated assay")],
        records: vec![SavedRecord {
            label: "ClinGen VCEP".into(),
            year: ReportDate::from_evaluation(Some("2026-03-27")),
            class: Some(Class::Pathogenic),
            reported_tier: None,
            condition: Some(sample_condition()),
            source: Some(RecordSource {
                accession: "SCV000145419".into(),
                review_status: "reviewed by expert panel".into(),
                last_evaluated: Some("2026-03-27".into()),
                stated_criteria: Some("PS3_Moderate, PM2_Supporting".into()),
                narrative: "Expert panel summary".into(),
                pubmed_ids: vec!["9042909".into()],
                imported_on: "2026-12-21".into(),
            }),
            criteria: vec![Applied::new("PM2", Strength::Moderate)],
        }],
        comparison_record: Some(0),
        identity: Some(sample_identity("CA024770")),
        condition: Some(sample_condition()),
        review,
    }
}

#[test]
fn new_case_creates_valid_default_case_with_current_rules() {
    let case = empty_case();
    assert_eq!(case.format, CASE_FORMAT);
    assert_eq!(case.saved_on, "2026-12-21");
    assert_eq!(case.rule_set, rules().reference());
    assert_eq!(case.gene_decision, GeneDecision::NotDecided);
    assert!(case.today.is_empty() && case.records.is_empty());
    assert!(case.check(rules()).is_ok());
    assert!(engine::new_case("not-a-date").is_err(), "invalid saved_on date must be rejected");
}

#[test]
fn load_and_save_case_preserve_all_fields_and_reject_invalid_inputs() {
    let full = full_case();
    let saved = engine::save_case(&full.to_json()).expect("save_case succeeds");
    let reloaded_json = engine::load_case(&saved).expect("load_case succeeds");
    let reloaded: CaseFile = serde_json::from_str(&reloaded_json).expect("valid CaseFile");
    assert_eq!(reloaded, full);

    assert!(engine::load_case("{not json").is_err());
    assert!(engine::load_case(r#"{"format":999}"#).is_err());
    let mut bad_unknown = serde_json::to_value(&full).unwrap();
    bad_unknown["extra_field"] = serde_json::json!(true);
    assert!(engine::load_case(&bad_unknown.to_string()).is_err());
    assert!(engine::save_case(&bad_unknown.to_string()).is_err());

    let mut bad_gene = full;
    bad_gene.gene = "Not A Gene!".into();
    assert!(engine::save_case(&bad_gene.to_json()).is_err());
}

fn find_criterion<'a>(list: &'a [CriterionDto], code: &str) -> &'a CriterionDto {
    list.iter().find(|c| c.code == code).expect("criterion present")
}

#[test]
fn criteria_exposes_all_28_criteria_with_strengths_guides_and_gene_levels() {
    let list: Vec<CriterionDto> = serde_json::from_str(&engine::criteria().unwrap()).unwrap();
    assert_eq!(list.len(), 28);

    let pvs1 = find_criterion(&list, "PVS1");
    assert_eq!(pvs1.default_strength, "very_strong");
    assert_eq!(pvs1.strengths, vec!["supporting", "moderate", "strong", "very_strong"]);
    assert!(pvs1.guides.iter().any(|g| g.id == "nmd" && g.strength == "very_strong"));
    assert!(pvs1.guides.iter().all(|g| !g.strength.is_empty()));
    let levels: Vec<&str> = pvs1.gene_levels.iter().map(|g| g.id.as_str()).collect();
    assert_eq!(levels, vec!["established", "lower_one", "lower_two"]);

    let pm2 = find_criterion(&list, "PM2");
    assert_eq!(
        (pm2.default_strength.as_str(), pm2.strengths.as_slice()),
        ("supporting", &["supporting".to_string()][..])
    );

    let ba1 = find_criterion(&list, "BA1");
    assert_eq!(
        (ba1.default_strength.as_str(), ba1.strengths.as_slice()),
        ("stand_alone", &["stand_alone".to_string()][..])
    );
}

#[test]
fn assess_always_carries_full_unverified_status_and_never_classifies_without_counted_evidence() {
    let result = assess(&empty_case());
    assert_eq!(result.status, format!("UNVERIFIED rules v{}", rules().meta.version));
    assert_eq!((result.points, result.classification.as_deref()), (0, None));
    assert!(!result.reasons.is_empty() && result.items.is_empty());

    let mut discouraged = empty_case();
    discouraged.today = vec![Applied::new("PP5", Strength::Supporting)];
    let result = assess(&discouraged);
    assert_eq!((result.points, result.classification.as_deref()), (0, None));
    assert_eq!((result.items.len(), result.items[0].counted, result.items[0].points), (1, false, 0));
    assert!(result.warnings.iter().any(|w| w.contains("PP5") && w.contains("not counted")));
}

#[test]
fn assess_enforces_ba1_exception_list_today() {
    let mut plain = empty_case();
    plain.gene_decision = GeneDecision::Established;
    plain.today = vec![Applied::new("BA1", Strength::StandAlone)];
    let ok = assess(&plain);
    assert_eq!((ok.classification.as_deref(), ok.points), (Some("Benign"), -8));

    let mut listed = plain;
    listed.identity = Some(sample_identity("ca113795"));
    let withheld = assess(&listed);
    assert_eq!((withheld.classification.as_deref(), withheld.points), (None, -8));
    assert!(withheld.reasons.iter().any(|r| r.contains("BA1 exception")), "{:?}", withheld.reasons);

    listed.today = vec![Applied::new("BS1", Strength::Strong)];
    assert_eq!(assess(&listed).classification.as_deref(), Some("Likely benign"));
}

#[test]
fn assess_enforces_gene_of_uncertain_significance_limit() {
    let mut case = empty_case();
    case.gene_decision = GeneDecision::Established;
    case.today = vec![
        Applied::new("PS3", Strength::Strong),
        Applied::new("PS4", Strength::Strong),
        Applied::new("PM2", Strength::Supporting),
        Applied::new("PP3", Strength::Supporting),
    ];
    let established = assess(&case);
    assert_eq!((established.classification.as_deref(), established.points), (Some("Pathogenic"), 10));

    case.gene_decision = GeneDecision::NotEstablished;
    let gus = assess(&case);
    assert_eq!((gus.classification.as_deref(), gus.points), (Some("Uncertain significance (VUS)"), 10));
    assert!(gus.reasons.iter().any(|r| r.to_lowercase().contains("gene")), "{:?}", gus.reasons);

    case.today = vec![Applied::new("BS1", Strength::Strong), Applied::new("BP4", Strength::Supporting)];
    assert_eq!(assess(&case).classification.as_deref(), Some("Likely benign"));
}

#[test]
fn assess_validates_pvs1_guide_and_gene_level() {
    let mut case = empty_case();
    case.gene_decision = GeneDecision::Established;

    let rejected = [
        Applied::new("PVS1", Strength::VeryStrong),
        Applied::guided("PVS1", Strength::VeryStrong, "nmd"),
        Applied::guided("PVS1", Strength::VeryStrong, "nmd").with_gene_level("lower_one"),
        Applied::new("PM2", Strength::Moderate),
    ];
    for item in rejected {
        case.today = vec![item];
        assert!(engine::assess_case(&case.to_json()).is_err());
    }

    case.today = vec![Applied::guided("PVS1", Strength::Strong, "nmd").with_gene_level("lower_one")];
    let lowered = assess(&case);
    assert_eq!((lowered.points, lowered.classification.as_deref()), (4, Some("Uncertain significance (VUS)")));

    case.today = vec![Applied::guided("PVS1", Strength::VeryStrong, "nmd").with_gene_level("established")];
    let full = assess(&case);
    assert_eq!((full.points, full.classification.as_deref()), (8, Some("Likely pathogenic")));
}

#[test]
fn assess_withholds_on_conflicts_and_combination_overuse() {
    let mut case = empty_case();
    case.gene_decision = GeneDecision::Established;

    case.today = vec![Applied::new("PP3", Strength::Supporting), Applied::new("BP4", Strength::Supporting)];
    let conflict = assess(&case);
    assert_eq!(conflict.classification, None);
    assert!(conflict.reasons.iter().any(|r| r.contains("PP3") && r.contains("BP4")), "{:?}", conflict.reasons);

    case.today = vec![Applied::new("PP1", Strength::Strong), Applied::new("PP4", Strength::Strong)];
    let over = assess(&case);
    assert_eq!(over.classification, None);
    assert!(over.reasons.iter().any(|r| r.contains("PP1") && r.contains("PP4")), "{:?}", over.reasons);
}

#[test]
fn assess_emits_other_rule_warning_when_case_saved_with_different_rules() {
    let mut case = empty_case();
    case.gene_decision = GeneDecision::Established;
    case.rule_set.version = "0.14.0-draft".into();
    case.today = vec![Applied::new("PS3", Strength::Strong)];
    let result = assess(&case);
    assert_eq!(result.classification.as_deref(), Some("Uncertain significance (VUS)"));
    assert!(
        result.warnings.iter().any(|w| w.contains("0.14.0-draft") && w.contains(&rules().meta.version)),
        "expected other-rule warning, got {:?}",
        result.warnings
    );
}

fn assert_erepo_row_matches(idx: usize, row: &PanelClassification) {
    let actual: ErepoRowDto = serde_json::from_str(&engine::assess_erepo_row(&row.met).unwrap()).unwrap();
    match classivar_core::benchmark::evaluate(rules(), row) {
        Evaluation::NoEvidence => assert_eq!(actual.kind, "no_evidence", "row {idx}"),
        Evaluation::Unreadable => assert_eq!(actual.kind, "unreadable", "row {idx}"),
        Evaluation::Scored(_) => {
            let applied = parse_met(rules(), &row.met).unwrap();
            let native = rules().assess_as(&applied, Counting::AsRecorded).unwrap();
            let expected = (
                "scored",
                native.class().map(Class::label),
                native.classic_class.map(Class::label),
                native.total_points,
                native.pathogenic_points,
                native.benign_points,
                native.both_sides_met,
                native.conflicts.len(),
                native.combination_overuse.len(),
                native.class().is_none(),
            );
            let got = (
                actual.kind.as_str(),
                actual.classification.as_deref(),
                actual.classic_classification.as_deref(),
                actual.points,
                actual.pathogenic_points,
                actual.benign_points,
                actual.both_sides_met,
                actual.conflicts,
                actual.combination_overuse,
                actual.withheld,
            );
            assert_eq!(got, expected, "row {idx}");
        }
    }
}

#[test]
fn erepo_adapter_matches_native_core_on_all_13864_rows() {
    let rows = parse_snapshot(EREPO_SNAPSHOT).expect("ERepo snapshot parses");
    assert_eq!(rows.len(), 13_864);
    for (idx, row) in rows.iter().enumerate() {
        assert_erepo_row_matches(idx, row);
    }
}

#[test]
fn opening_a_case_says_which_rules_it_was_saved_with() {
    let open = |case: &CaseFile| -> classivar_wasm::dto::OpenedCaseDto {
        serde_json::from_str(&engine::open_case(&case.to_json()).unwrap()).unwrap()
    };
    let mut case = empty_case();
    assert_eq!((open(&case).rules_note, open(&case).rules_differ), (None, false));

    case.rule_set.sha256 = None;
    let unproven = open(&case);
    assert!(!unproven.rules_differ);
    assert!(unproven.rules_note.unwrap().contains("fingerprint unknown"));

    case.rule_set.sha256 = Some("0".repeat(64));
    let changed = open(&case);
    assert!(changed.rules_differ);
    assert!(changed.rules_note.unwrap().contains("not identical"));
}

#[test]
fn open_case_carries_forward_today_strengths_and_reports_changes() {
    let mut old = empty_case();
    old.today = vec![
        Applied::new("PP3", Strength::VeryStrong).with_reason("old score"),
        Applied::new("PM2", Strength::Moderate),
        Applied::new("BP7", Strength::Moderate),
        Applied::new("PVS1", Strength::VeryStrong).with_gene_level("established"),
        Applied::new("PS1", Strength::Moderate).with_reason("kept reason"),
    ];
    let opened_json = engine::open_case(&old.to_json()).expect("open_case lowers older strengths");
    let opened: classivar_wasm::dto::OpenedCaseDto = serde_json::from_str(&opened_json).expect("valid OpenedCaseDto");
    let case: CaseFile = serde_json::from_value(opened.case_file).expect("valid CaseFile");
    let by_code: BTreeMap<&str, &Applied> = case.today.iter().map(|a| (a.code.as_str(), a)).collect();

    assert_eq!(by_code["PP3"].strength, Strength::Strong);
    assert_eq!(by_code["PP3"].reason, None, "lowered strength clears reason");
    assert_eq!(by_code["PM2"].strength, Strength::Supporting);
    assert_eq!(by_code["BP7"].strength, Strength::Supporting);
    assert!(!by_code.contains_key("PVS1"), "ambiguous guide is never guessed");
    assert_eq!(by_code["PS1"].reason.as_deref(), Some("kept reason"));
    assert!(opened.notes.iter().any(|n| n.contains("PP3 lowered to Strong")));
    assert!(opened.notes.iter().any(|n| n.contains("PM2 lowered to Supporting")));
    assert!(opened.notes.iter().any(|n| n.contains("BP7 lowered to Supporting")));
    assert!(opened.notes.iter().any(|n| n.contains("PVS1 needs its strength guide")));
    assert!(engine::assess_case(&case.to_json()).is_ok());
}

#[test]
fn criteria_and_assessment_dtos_expose_discouraged_and_class_min_points() {
    let list: Vec<CriterionDto> =
        serde_json::from_str(&engine::criteria().expect("criteria")).expect("CriterionDto list");
    let pp5 = list.iter().find(|c| c.code == "PP5").expect("PP5");
    let bp6 = list.iter().find(|c| c.code == "BP6").expect("BP6");
    let pvs1 = list.iter().find(|c| c.code == "PVS1").expect("PVS1");
    assert!(pp5.discouraged);
    assert!(bp6.discouraged);
    assert!(!pvs1.discouraged);

    let assessed = assess(&empty_case());
    let expected = &rules().class_min_points;
    assert_eq!(assessed.class_min_points.pathogenic, expected.pathogenic);
    assert_eq!(assessed.class_min_points.likely_pathogenic, expected.likely_pathogenic);
    assert_eq!(assessed.class_min_points.vus, expected.vus);
    assert_eq!(assessed.class_min_points.likely_benign, expected.likely_benign);
}
