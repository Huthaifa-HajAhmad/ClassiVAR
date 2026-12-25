//! Phase 5 tests for `classivar-wasm`: rules bundle, review plan (Suggested/Guided/facts/hints),
//! guide strength checking, all seven helper readers, and custom rule loading.

use std::collections::{BTreeMap, BTreeSet};

use classivar_core::case::{CaseReview, Observation, Origin, ReviewDecision};
use classivar_core::{Applied, CaseFile, GeneDecision, RuleSet, Strength};
use classivar_wasm::engine;
use classivar_wasm::review;
use classivar_wasm::review_dto::{
    DeNovoReadingDto, EvidenceReadingDto, GuideStrengthDto, LocusReadingDto, NonSegregationReadingDto, Pm3ReadingDto,
    PopulationResultDto, ReviewPlanDto, RulesBundleDto,
};

fn rules() -> &'static RuleSet {
    RuleSet::builtin().expect("built-in rules are valid")
}

fn empty_case() -> CaseFile {
    let json = engine::new_case("2026-12-21").expect("new_case succeeds");
    serde_json::from_str(&json).expect("valid CaseFile")
}

fn plan(case: &CaseFile, open_step: Option<usize>) -> ReviewPlanDto {
    let json = review::review_plan(&case.to_json(), open_step).expect("review_plan succeeds");
    serde_json::from_str(&json).expect("valid ReviewPlanDto")
}

#[test]
fn rules_bundle_exposes_meta_sources_criteria_details_facts_path_and_helper_tables() {
    let json = review::rules_bundle().expect("rules_bundle succeeds");
    let bundle: RulesBundleDto = serde_json::from_str(&json).expect("valid RulesBundleDto");

    assert_eq!(bundle.meta.id, rules().meta.id);
    assert_eq!(bundle.meta.version, rules().meta.version);
    assert_eq!(bundle.meta.status, "unverified");
    assert_eq!(bundle.meta.status_label, format!("UNVERIFIED rules v{}", rules().meta.version));
    assert!(!bundle.meta.is_custom);
    assert_eq!(bundle.class_min_points.pathogenic, rules().class_min_points.pathogenic);
    assert_eq!(bundle.class_min_points.likely_pathogenic, rules().class_min_points.likely_pathogenic);
    assert_eq!(bundle.class_min_points.vus, rules().class_min_points.vus);
    assert_eq!(bundle.class_min_points.likely_benign, rules().class_min_points.likely_benign);
    assert!(!bundle.sources.is_empty());
    assert_eq!(bundle.criteria.len(), 28);
    assert_eq!(bundle.facts.len(), rules().facts.len());
    assert_eq!(bundle.path.len(), rules().path.as_ref().unwrap().len());

    let pvs1 = bundle.criteria.iter().find(|c| c.code == "PVS1").expect("PVS1");
    assert!(pvs1.gene_levels.iter().any(|g| g.steps.is_none()), "includes non-applying gene level");
    assert!(pvs1.guides.iter().any(|g| g.strength.is_none()), "includes non-applying guide option");
    assert!(pvs1.note.is_some());

    let bp7 = bundle.criteria.iter().find(|c| c.code == "BP7").expect("BP7");
    assert_eq!(bp7.strengths, vec!["supporting", "strong"]);
    assert!(!bp7.strength_source.is_empty());
    assert_eq!(bp7.points["strong"], -rules().magnitude(Strength::Strong));

    let pop = bundle.helpers.population.expect("population helper");
    assert!(pop.ba1_frequency > 0.0);
    assert!(pop.ba1_min_alleles >= 2000);
    assert!(bundle.helpers.predictors.iter().any(|p| p.id == "revel"));
    assert!(bundle.helpers.predictors.iter().any(|p| p.id == "spliceai"));
    assert!(bundle.helpers.functional.is_some());
    assert!(bundle.helpers.locus_evidence.is_some());
    assert!(bundle.helpers.non_segregation.is_some());
    assert!(bundle.helpers.de_novo.is_some());
    assert!(bundle.helpers.pm3.is_some());
}

#[test]
fn review_plan_ranks_hint_then_deferred_then_observation_then_unreviewed() {
    let mut case = empty_case();
    case.review = CaseReview {
        decisions: BTreeMap::from([("PS3".to_string(), ReviewDecision::Deferred)]),
        observations: vec![Observation {
            source: "ClinVar".into(),
            finding: "Family segregation reported".into(),
            reason: "Primary paper".into(),
            origin: Origin::Documented,
            verified: false,
            codes: BTreeSet::from(["PP1".to_string()]),
            report: None,
        }],
        facts: BTreeMap::from([("consequence".to_string(), "missense".to_string())]),
        prediction_tool: None,
    };

    let p = plan(&case, Some(0));
    assert_eq!(p.total_progress.reviewed, 1);
    assert_eq!(p.total_progress.deferred, 1);
    assert_eq!(p.total_progress.total, 26); // 28 minus PP5/BP6 reference-only
    assert_eq!(p.criteria_states.get("PS3").map(String::as_str), Some("deferred"));
    assert_eq!(p.criteria_states.get("PP5").map(String::as_str), Some("reference_only"));
    assert_eq!(p.criteria_states.get("BA1").map(String::as_str), Some("not_yet_reviewed"));

    // Suggested order puts hinted steps first, then deferred, then observation, then unreviewed.
    let order_ids: Vec<&str> = p.suggested_order.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(order_ids[0], "variant-type");
    assert_eq!(p.suggested_order[0].rank_kind, "hint");
    assert!(p.suggested_order[0].reason.contains("Consequence: Missense"));
    assert_eq!(order_ids[1], "predictors");
    assert_eq!(p.suggested_order[1].rank_kind, "hint");
    assert_eq!(order_ids[2], "functional");
    assert_eq!(p.suggested_order[2].rank_kind, "deferred");
    assert!(p.suggested_order[2].reason.contains("PS3"));
    assert_eq!(order_ids[3], "segregation");
    assert_eq!(p.suggested_order[3].rank_kind, "observation");
    assert!(p.suggested_order[3].known_findings.iter().any(|f| f.contains("Family segregation")));
    assert_eq!(order_ids.len(), 9, "reference-only step is excluded from unresolved list");
    assert_eq!(p.suggested_order[4].rank_kind, "unreviewed");
    assert!(!order_ids.contains(&"other-sources"), "reference-only step is not unresolved");
}

#[test]
fn review_plan_reports_rivals_set_aside_and_rule_mismatch() {
    let mut case = empty_case();
    case.gene_decision = GeneDecision::Established;
    case.rule_set.version = "0.9.0-old".into();
    case.today = vec![Applied::new("PM2", Strength::Supporting)];
    case.review = CaseReview {
        decisions: BTreeMap::from([("OLD_CODE".to_string(), ReviewDecision::Deferred)]),
        observations: vec![],
        facts: BTreeMap::from([("old_fact".to_string(), "yes".to_string())]),
        prediction_tool: Some("tool-of-other-rules".into()),
    };

    let p = plan(&case, Some(0));
    assert!(p.rule_mismatch);
    assert!(p.rule_mismatch_message.as_deref().unwrap_or("").contains("0.9.0-old"));
    assert!(p.set_aside.contains(&"OLD_CODE".to_string()));
    assert!(p.set_aside.contains(&"old_fact".to_string()));
    assert!(p.set_aside.contains(&"tool-of-other-rules".to_string()));
    assert_eq!(p.rivals.get("BA1"), Some(&vec!["PM2".to_string()]));
    assert_eq!(p.rivals.get("BS1"), Some(&vec!["PM2".to_string()]));
    assert!(p.rivals.get("PP3").is_none_or(Vec::is_empty));
}

#[test]
fn check_guide_strength_computes_engine_strength_without_ts_math() {
    let full: GuideStrengthDto =
        serde_json::from_str(&review::check_guide_strength("PVS1", "nmd", Some("established".into())).unwrap())
            .unwrap();
    assert_eq!(full.strength.as_deref(), Some("very_strong"));

    let lowered: GuideStrengthDto =
        serde_json::from_str(&review::check_guide_strength("PVS1", "nmd", Some("lower_one".into())).unwrap()).unwrap();
    assert_eq!(lowered.strength.as_deref(), Some("strong"));

    let missing_gene: GuideStrengthDto =
        serde_json::from_str(&review::check_guide_strength("PVS1", "nmd", None).unwrap()).unwrap();
    assert_eq!(missing_gene.strength, None);
    assert!(missing_gene.reason.is_some());
}

#[test]
fn helper_readers_delegate_to_core_for_all_seven_helpers() {
    // 1. Population
    let pop_input = serde_json::json!({
        "frequency": 0.08,
        "alleles": 10000,
        "filtering_frequency": null,
        "absent": false,
        "inheritance": "autosomal_dominant",
        "architecture": null,
        "gene_ba1": null,
        "gene_bs1": null,
        "gene_pm2": null
    })
    .to_string();
    let pop: PopulationResultDto = serde_json::from_str(&review::read_population(&pop_input, false).unwrap()).unwrap();
    assert_eq!(pop.findings[0].code, "BA1");
    assert_eq!(pop.findings[0].reading.as_ref().unwrap().strength, "stand_alone");
    let pop_exempt: PopulationResultDto =
        serde_json::from_str(&review::read_population(&pop_input, true).unwrap()).unwrap();
    assert!(pop_exempt.findings[0].reading.is_none());

    // 2. Predictor
    let pred: Option<EvidenceReadingDto> =
        serde_json::from_str(&review::read_predictor("revel", 0.95).unwrap()).unwrap();
    assert_eq!(pred.as_ref().unwrap().code, "PP3");
    assert_eq!(pred.as_ref().unwrap().strength, "strong");
    let pred_mid: Option<EvidenceReadingDto> =
        serde_json::from_str(&review::read_predictor("revel", 0.5).unwrap()).unwrap();
    assert!(pred_mid.is_none());

    // 3. Functional (controls + OddsPath)
    let fn_ctrl: Option<EvidenceReadingDto> =
        serde_json::from_str(&review::read_functional_controls(true, true, 6, 6).unwrap()).unwrap();
    assert_eq!(fn_ctrl.as_ref().unwrap().code, "PS3");
    assert_eq!(fn_ctrl.as_ref().unwrap().strength, "moderate");
    let fn_odds: Option<EvidenceReadingDto> = serde_json::from_str(&review::read_oddspath(500.0).unwrap()).unwrap();
    assert_eq!(fn_odds.as_ref().unwrap().code, "PS3");
    assert_eq!(fn_odds.as_ref().unwrap().strength, "very_strong");
    let fn_odds_strong: Option<EvidenceReadingDto> =
        serde_json::from_str(&review::read_oddspath(20.0).unwrap()).unwrap();
    assert_eq!(fn_odds_strong.as_ref().unwrap().strength, "strong");

    // 4. Locus (PP1 + PP4)
    let seg_id = &rules().locus_evidence.as_ref().unwrap().segregation[0].id;
    let locus_input = serde_json::json!({
        "diagnostic_yield": 80.0,
        "variants_on_allele": 1,
        "segregation_counts": [{ "kind_id": seg_id, "count": 3 }],
        "pp1_allowed": true
    })
    .to_string();
    let locus: LocusReadingDto = serde_json::from_str(&review::read_locus(&locus_input).unwrap()).unwrap();
    assert!(locus.total > 0.0);
    assert!(!locus.choices.is_empty());

    // Only this gene causes the phenotype: family evidence adds nothing and cannot become PP4.
    let family_only = |variants: u32, pp1_allowed: bool| {
        let counts = [serde_json::json!({ "kind_id": seg_id, "count": 4 })];
        let input = serde_json::json!({ "variants_on_allele": variants, "segregation_counts": counts, "pp1_allowed": pp1_allowed });
        review::read_locus(&input.to_string())
    };
    let one_gene: LocusReadingDto = serde_json::from_str(&family_only(1, false).unwrap()).unwrap();
    assert_eq!((one_gene.pp1_points, one_gene.total), (0.0, 0.0));
    assert!(one_gene.choices.is_empty());
    // The paper shares family points among several variants with a table this program does not have.
    assert!(family_only(2, true).unwrap_err().contains("Table S1"));
    assert!(family_only(2, false).is_ok(), "PP1 is not counted, so there is nothing to share");

    // 5. Non-segregation (BS4)
    let first_bs4 = &rules().non_segregation.as_ref().unwrap().situations[0];
    let bs4: NonSegregationReadingDto =
        serde_json::from_str(&review::read_non_segregation(&first_bs4.id).unwrap()).unwrap();
    assert_eq!(bs4.applies, first_bs4.applies);
    assert_eq!(bs4.reading.is_some(), first_bs4.applies);

    // 6. De novo (PS2 / PM6)
    let dn_rows = rules().de_novo.as_ref().unwrap().phenotypes.len();
    let counts: Vec<[u32; 2]> = (0..dn_rows).map(|i| if i == 0 { [1, 0] } else { [0, 0] }).collect();
    let dn_input = serde_json::json!({
        "counts": counts,
        "recessive_without_second_variant": false
    })
    .to_string();
    let dn: DeNovoReadingDto = serde_json::from_str(&review::read_de_novo(&dn_input).unwrap()).unwrap();
    assert!(dn.points > 0.0);
    assert!(dn.evidence.is_some());
    assert!(dn.pm6.is_some());

    // 7. PM3
    let pm3_rows = rules().pm3.as_ref().unwrap().rows.len();
    let pm3_counts: Vec<u32> = (0..pm3_rows).map(|i| if i == 0 { 1 } else { 0 }).collect();
    let pm3: Pm3ReadingDto =
        serde_json::from_str(&review::read_pm3(&serde_json::to_string(&pm3_counts).unwrap()).unwrap()).unwrap();
    assert!(pm3.points > 0.0);
    assert!(pm3.evidence.is_some());
}

#[test]
fn custom_rules_validate_load_reject_unsigned_reviewed_and_reset() {
    let builtin_toml = include_str!("../../../rules/acmg-amp-points.toml");
    let custom_toml = builtin_toml.replace("version = \"0.19.0-draft\"", "version = \"9.9.9-custom\"");

    // Reject reviewed without signoffs.
    let reviewed_toml = custom_toml.replace("status = \"unverified\"", "status = \"reviewed\"").replace(
        "version = \"9.9.9-custom\"",
        "version = \"9.9.9-custom\"\nreviewed_by = \"Dr Example\"\nreviewed_on = \"2026-12-21\"",
    );
    assert!(engine::validate_custom_rules(&reviewed_toml, None).is_err());
    assert!(engine::set_custom_rules(&reviewed_toml, None).is_err());

    // Reject malformed TOML.
    assert!(engine::validate_custom_rules("[meta\nbroken", None).is_err());

    // Valid unverified custom rules load and update bundle + assessment status.
    let bundle_json = engine::set_custom_rules(&custom_toml, None).expect("custom rules accepted");
    let bundle: RulesBundleDto = serde_json::from_str(&bundle_json).unwrap();
    assert_eq!(bundle.meta.version, "9.9.9-custom");
    assert!(bundle.meta.is_custom);
    assert_eq!(bundle.meta.status_label, "UNVERIFIED rules v9.9.9-custom");

    let case = empty_case();
    let assessed: classivar_wasm::dto::AssessmentDto =
        serde_json::from_str(&engine::assess_case(&case.to_json()).unwrap()).unwrap();
    assert_eq!(assessed.status, "UNVERIFIED rules v9.9.9-custom");

    // Reset restores built-in rules cleanly.
    let reset_json = engine::reset_custom_rules().expect("reset succeeds");
    let reset: RulesBundleDto = serde_json::from_str(&reset_json).unwrap();
    assert!(!reset.meta.is_custom);
    assert_eq!(reset.meta.version, rules().meta.version);
}

#[test]
fn set_custom_rules_for_case_validates_current_case_before_switching() {
    let builtin_toml = include_str!("../../../rules/acmg-amp-points.toml");
    let mut custom_toml = builtin_toml.replace("version = \"0.19.0-draft\"", "version = \"9.9.8-strict\"");
    // Disallow PM2 at any strength above supporting (already supporting) — test with an invalid
    // case carrying a criterion state that the custom rules reject (e.g., PM2 Moderate in today).
    let mut bad_case = empty_case();
    bad_case.today = vec![Applied::new("PM2", Strength::Moderate)];
    assert!(engine::set_custom_rules_for_case(&custom_toml, None, &bad_case.to_json()).is_err());

    // Active rules must still be built-in after rejection.
    let bundle: RulesBundleDto = serde_json::from_str(&review::rules_bundle().unwrap()).unwrap();
    assert!(!bundle.meta.is_custom);
    assert_eq!(bundle.meta.version, rules().meta.version);

    // Valid case switches cleanly and returns bundle.
    custom_toml = custom_toml.replace("9.9.8-strict", "9.9.8-ok");
    let valid_case = empty_case();
    let loaded: RulesBundleDto =
        serde_json::from_str(&engine::set_custom_rules_for_case(&custom_toml, None, &valid_case.to_json()).unwrap())
            .unwrap();
    assert_eq!(loaded.meta.version, "9.9.8-ok");
    assert!(loaded.meta.is_custom);

    // Reset with current case also validates and succeeds.
    let mut updated = valid_case;
    updated.rule_set.version = "9.9.8-ok".into();
    let reset: RulesBundleDto =
        serde_json::from_str(&engine::reset_custom_rules_for_case(&updated.to_json()).unwrap()).unwrap();
    assert!(!reset.meta.is_custom);
}

#[test]
fn the_table_shown_comes_from_the_custom_rules_in_use() {
    let builtin_toml = include_str!("../../../rules/acmg-amp-points.toml");
    let mut case = empty_case();
    case.today = vec![Applied::new("PM2", Strength::Supporting)];
    let shown = || classivar_wasm::compare::combining_table(&case.to_json()).unwrap();
    assert!(shown().contains("ClinGen 2020"));
    let custom = builtin_toml.replace("added_by = \"ClinGen 2020\"", "added_by = \"A custom panel\"");
    engine::set_custom_rules(&custom, None).unwrap();
    let with_custom = shown();
    engine::reset_custom_rules().unwrap();
    assert!(with_custom.contains("A custom panel") && !with_custom.contains("ClinGen 2020"));
}
