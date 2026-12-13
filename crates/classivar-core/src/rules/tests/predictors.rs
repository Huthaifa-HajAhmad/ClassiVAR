//! PP3 and BP4 score limits of the prediction tools.

use super::*;

fn reading(tool: &str, score: f64) -> Option<(&'static str, Strength, Strength)> {
    RuleSet::builtin().unwrap().read_predictor(tool, score).map(|r| (r.code, r.published, r.strength))
}

#[test]
fn probability_scores_outside_the_published_scale_give_no_evidence() {
    for tool in ["revel", "mutpred2", "vest4", "alphamissense", "varity-r", "spliceai"] {
        assert_eq!(reading(tool, 1.7), None, "{tool}");
        assert_eq!(reading(tool, -0.001), None, "{tool}");
        assert!(reading(tool, 1.0).is_some(), "{tool}");
        assert!(reading(tool, 0.0).is_some(), "{tool}");
    }
    assert!(reading("bayesdel-noaf", -0.5).is_some());
}

#[test]
fn revel_scores_follow_pejaver_2022_table_2() {
    use Strength::*;
    // Each pair of lines: a score just inside a band, and the limit itself.
    assert_eq!(reading("revel", 0.644), Some(("PP3", Supporting, Supporting)));
    assert_eq!(reading("revel", 0.772), Some(("PP3", Supporting, Supporting)));
    assert_eq!(reading("revel", 0.773), Some(("PP3", Moderate, Moderate)));
    assert_eq!(reading("revel", 0.931), Some(("PP3", Moderate, Moderate)));
    assert_eq!(reading("revel", 0.932), Some(("PP3", Strong, Strong)));
    assert_eq!(reading("revel", 1.0), Some(("PP3", Strong, Strong)));
    assert_eq!(reading("revel", 0.290), Some(("BP4", Supporting, Supporting)));
    assert_eq!(reading("revel", 0.183), Some(("BP4", Moderate, Moderate)));
    // Between the two sides, the table gives no evidence at all.
    assert_eq!(reading("revel", 0.291), None);
    assert_eq!(reading("revel", 0.5), None);
    assert_eq!(reading("revel", 0.643), None);
}

#[test]
fn a_strong_benign_score_gives_bp4_strong_and_very_strong_is_lowered_to_strong() {
    use Strength::*;
    // Pejaver 2022 rates REVEL <= 0.016 as Strong and <= 0.003 as Very Strong, and its
    // Table 3 recommends BP4 up to Strong. The 2015 framework has no Very Strong benign
    // level, so that reading applies Strong and keeps the published level for display.
    assert_eq!(reading("revel", 0.016), Some(("BP4", Strong, Strong)));
    assert_eq!(reading("revel", 0.003), Some(("BP4", VeryStrong, Strong)));
    assert_eq!(reading("revel", 0.0), Some(("BP4", VeryStrong, Strong)));
}

#[test]
fn the_other_calibrated_tools_read_their_own_limits() {
    use Strength::*;
    assert_eq!(reading("bayesdel-noaf", 0.50), Some(("PP3", Strong, Strong)));
    assert_eq!(reading("bayesdel-noaf", -0.36), Some(("BP4", Moderate, Moderate)));
    assert_eq!(reading("bayesdel-noaf", -0.18), Some(("BP4", Supporting, Supporting)));
    assert_eq!(reading("bayesdel-noaf", 0.0), None);
    assert_eq!(reading("mutpred2", 0.829), Some(("PP3", Moderate, Moderate)));
    assert_eq!(reading("mutpred2", 0.01), Some(("BP4", Strong, Strong)));
    assert_eq!(reading("vest4", 0.965), Some(("PP3", Strong, Strong)));
    assert_eq!(reading("vest4", 0.302), Some(("BP4", Moderate, Moderate)));
}

#[test]
fn spliceai_follows_walker_2023_and_never_goes_above_supporting() {
    use Strength::*;
    let rules = RuleSet::builtin().unwrap();
    // PP3 at 0.2 or more, BP4 at 0.1 or less; both are applied at Supporting
    // although the paper calibrated them to Moderate.
    assert_eq!(reading("spliceai", 0.2), Some(("PP3", Supporting, Supporting)));
    assert_eq!(reading("spliceai", 0.99), Some(("PP3", Supporting, Supporting)));
    assert_eq!(reading("spliceai", 0.1), Some(("BP4", Supporting, Supporting)));
    assert_eq!(reading("spliceai", 0.0), Some(("BP4", Supporting, Supporting)));
    // Between 0.1 and 0.2 the paper gives no evidence either way.
    assert_eq!(reading("spliceai", 0.11), None);
    assert_eq!(reading("spliceai", 0.19), None);
    // SpliceAI delta scores run from 0 to 1; a typo outside that gives nothing.
    assert_eq!(reading("spliceai", -0.01), None);
    assert_eq!(reading("spliceai", 1.01), None);
    let tool = rules.predictor("spliceai").unwrap();
    assert_eq!(tool.calibrated, Some(Moderate));
    assert_eq!((tool.min_score, tool.max_score), (Some(0.0), Some(1.0)));
    assert!(tool.eligibility.as_deref().is_some_and(|text| text.contains("donor")));
}

#[test]
fn every_predictor_names_the_table_its_numbers_come_from() {
    let rules = RuleSet::builtin().unwrap();
    assert!(rules.predictors.iter().all(|p| !p.reference.trim().is_empty()));
    assert_eq!(rules.predictor("spliceai").unwrap().reference, "Walker 2023, Table 1");
    assert_eq!(rules.predictor("revel").unwrap().reference, "Pejaver 2022, Table 2");
}

#[test]
fn a_score_that_is_not_a_number_or_an_unknown_tool_gives_nothing() {
    assert_eq!(reading("revel", f64::NAN), None);
    assert_eq!(reading("revel", f64::INFINITY), None);
    assert_eq!(reading("not-a-tool", 0.9), None);
}

#[test]
fn predictor_limits_that_run_the_wrong_way_are_refused() {
    // Strong must lie further from the middle than Moderate.
    assert!(matches!(
        edited(
            r#"{ strength = "strong", at = 0.932 }]
benign = [{ strength = "supporting", at = 0.290 }"#,
            r#"{ strength = "strong", at = 0.700 }]
benign = [{ strength = "supporting", at = 0.290 }"#
        ),
        Err(RuleError::BadPredictor { .. })
    ));
    // The benign and pathogenic sides may not overlap.
    assert!(matches!(
        edited(r#"{ strength = "supporting", at = 0.290 }"#, r#"{ strength = "supporting", at = 0.700 }"#),
        Err(RuleError::BadPredictor { .. })
    ));
    // A predictor must cite a source the file lists.
    assert!(matches!(
        edited(
            "id = \"vest4\"\nname = \"VEST4\"\nsource = \"pejaver2022\"",
            "id = \"vest4\"\nname = \"VEST4\"\nsource = \"nowhere\""
        ),
        Err(RuleError::UnknownSource { .. })
    ));
}

#[test]
fn a_predictor_must_name_the_table_its_limits_come_from() {
    // The reference is saved with the reason, so an empty one is refused.
    assert!(matches!(
        edited(r#"reference = "Pejaver 2022, Table 2""#, r#"reference = """#),
        Err(RuleError::BadPredictor { .. })
    ));
    // A file written before the field existed gets the loader's message, not a serde error.
    assert!(matches!(edited("reference = \"Pejaver 2022, Table 2\"\n", ""), Err(RuleError::BadPredictor { .. })));
}

#[test]
fn predictor_metadata_that_would_mislead_is_refused() {
    assert!(matches!(edited("at = 0.932", "at = 1.7"), Err(RuleError::BadPredictor { .. })));
    // The range must be a pair with min below max.
    assert!(matches!(
        edited("min_score = 0.0\nmax_score = 1.0", "min_score = 1.0\nmax_score = 0.0"),
        Err(RuleError::BadPredictor { .. })
    ));
    assert!(matches!(
        edited("min_score = 0.0\nmax_score = 1.0", "min_score = 0.0"),
        Err(RuleError::BadPredictor { .. })
    ));
    // An empty confirmation text would render an empty condition.
    assert!(matches!(
        edited(
            r#"eligibility = "the variant is outside the donor and acceptor +/-1,2 positions""#,
            r#"eligibility = """#
        ),
        Err(RuleError::BadPredictor { .. })
    ));
    // The applied code cannot be stronger than the evidence the paper calibrated.
    let stronger_than_calibrated =
        BUILTIN.replacen(r#"calibrated = "moderate""#, r#"calibrated = "supporting""#, 1).replacen(
            r#"pathogenic = [{ strength = "supporting", at = 0.2 }]"#,
            r#"pathogenic = [{ strength = "moderate", at = 0.2 }]"#,
            1,
        );
    assert!(matches!(RuleSet::parse(&stronger_than_calibrated), Err(RuleError::BadPredictor { .. })));
}

#[test]
fn alphamissense_and_varity_r_follow_bergquist_2025_table_1() {
    use Strength::*;
    // AlphaMissense: Supporting 0.792-0.905, Moderate 0.906-0.971, the 3-point band
    // 0.972-0.989 counts as Moderate here, Strong from 0.990.
    assert_eq!(reading("alphamissense", 0.791), None);
    assert_eq!(reading("alphamissense", 0.792), Some(("PP3", Supporting, Supporting)));
    assert_eq!(reading("alphamissense", 0.906), Some(("PP3", Moderate, Moderate)));
    assert_eq!(reading("alphamissense", 0.980), Some(("PP3", Moderate, Moderate)));
    assert_eq!(reading("alphamissense", 0.990), Some(("PP3", Strong, Strong)));
    // The developers' cut-off (0.564) gives nothing.
    assert_eq!(reading("alphamissense", 0.564), None);
    assert_eq!(reading("alphamissense", 0.169), Some(("BP4", Supporting, Supporting)));
    assert_eq!(reading("alphamissense", 0.099), Some(("BP4", Moderate, Moderate)));
    // VARITY_R reaches Strong benign in the paper (Bergquist 2025, Table 1).
    assert_eq!(reading("varity-r", 0.675), Some(("PP3", Supporting, Supporting)));
    assert_eq!(reading("varity-r", 0.965), Some(("PP3", Strong, Strong)));
    assert_eq!(reading("varity-r", 0.036), Some(("BP4", Strong, Strong)));
    assert_eq!(reading("varity-r", 0.5), None);
}
