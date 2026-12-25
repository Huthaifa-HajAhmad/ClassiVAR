use super::*;
use crate::model::Strength::*;

fn rules() -> &'static RuleSet {
    RuleSet::builtin().expect("the built-in rules are valid")
}

fn applied(list: &[(&str, Strength)]) -> Vec<Applied> {
    list.iter()
        .map(|(code, strength)| match rules().criterion(code).and_then(|c| c.situation_for(*strength)) {
            // PVS1 also answers the gene-level question; "established" keeps the guide's strength.
            Some(situation) if !rules().criterion(code).unwrap().gene_level.is_empty() => {
                Applied::guided(*code, *strength, situation).with_gene_level("established")
            }
            Some(situation) => Applied::guided(*code, *strength, situation),
            None => Applied::new(*code, *strength),
        })
        .collect()
}

fn record(label: &str, year: u16, class: Class, list: &[(&str, Strength)]) -> Submission {
    Submission {
        label: label.into(),
        year: crate::ReportDate::year(year),
        reported_class: class,
        reported_tier: None,
        rule_set: None,
        condition: ConditionMatch::Same,
        criteria: applied(list),
    }
}

fn for_other_condition(mut submission: Submission) -> Submission {
    submission.condition = ConditionMatch::Different;
    submission
}

/// The fictional variant from the design sketch.
fn sketch_records() -> Vec<Submission> {
    vec![
        record("Lab A", 2019, Class::Vus, &[("PM2", Moderate), ("PP3", Supporting)]),
        record("Lab B", 2022, Class::Vus, &[("PM2", Moderate), ("PP3", Supporting), ("PP4", Supporting)]),
    ]
}

#[test]
fn the_sketch_example_holds_and_explains_the_pm2_rule_change() {
    let today = applied(&[("PM2", Supporting), ("PP3", Supporting), ("PP4", Supporting), ("PM5", Moderate)]);
    let r = rules().reevaluate(&sketch_records(), &today);

    assert_eq!(r.records[0].assessment.as_ref().unwrap().total_points, 3);
    assert_eq!(r.records[1].assessment.as_ref().unwrap().total_points, 4);
    assert_eq!(r.today.as_ref().unwrap().total_points, 5);
    assert_eq!(r.verdict, Some(Verdict::Holds));
    assert_eq!(
        r.reasons,
        vec![
            Reason::RuleChanged {
                code: "PM2".into(),
                from: Moderate,
                to: Supporting,
                source: "clingen-svi-pm2".into()
            },
            Reason::Added { code: "PM5".into(), strength: Moderate },
        ]
    );
    // Table rows follow the rule file order: PM2, PM5, PP3, PP4.
    let codes: Vec<&str> = r.rows.iter().map(|row| row.code.as_str()).collect();
    assert_eq!(codes, ["PM2", "PM5", "PP3", "PP4"]);
    assert_eq!(r.rows[0].cells, vec![Some(Moderate), Some(Moderate), Some(Supporting)]);
    assert_eq!(r.rows[1].cells, vec![None, None, Some(Moderate)]);
}

#[test]
fn new_strong_evidence_makes_an_upgrade_candidate() {
    let today =
        applied(&[("PM2", Supporting), ("PP3", Supporting), ("PP4", Supporting), ("PM5", Moderate), ("PS3", Strong)]);
    let r = rules().reevaluate(&sketch_records(), &today);
    assert_eq!(r.today.as_ref().unwrap().total_points, 9);
    assert_eq!(r.verdict, Some(Verdict::UpgradeCandidate));
    assert!(r.reasons.contains(&Reason::Added { code: "PS3".into(), strength: Strength::Strong }));
}

#[test]
fn dropping_evidence_from_a_likely_pathogenic_record_is_a_downgrade_candidate() {
    let records = vec![record("Lab A", 2020, Class::LikelyPathogenic, &[("PS3", Strong), ("PM2", Moderate)])];
    let today = applied(&[("PM2", Supporting)]);
    let r = rules().reevaluate(&records, &today);
    assert_eq!(r.verdict, Some(Verdict::DowngradeCandidate));
    assert!(r.reasons.contains(&Reason::Removed { code: "PS3".into() }));
}

#[test]
fn a_strength_changed_by_the_curator_is_not_called_a_rule_change() {
    let records = vec![record("Lab A", 2021, Class::Vus, &[("PP3", Supporting)])];
    let today = applied(&[("PP3", Moderate)]);
    let r = rules().reevaluate(&records, &today);
    assert_eq!(r.reasons, vec![Reason::StrengthChanged { code: "PP3".into(), from: Supporting, to: Moderate }]);
}

#[test]
fn only_a_move_from_the_2015_strength_to_todays_strength_is_a_rule_change() {
    let reasons = |code: &str, from, to| {
        rules().evidence_reasons(&record("Lab A", 2021, Class::Vus, &[(code, from)]), &applied(&[(code, to)]))
    };
    let changed = |code: &str, from, to| vec![Reason::StrengthChanged { code: code.into(), from, to }];
    // PP3 ends at its rule strength, but the rules never gave it another one.
    assert_eq!(reasons("PP3", Moderate, Supporting), changed("PP3", Moderate, Supporting));
    // PM2 ends at today's strength, but did not start at its 2015 strength.
    assert_eq!(reasons("PM2", Strong, Supporting), changed("PM2", Strong, Supporting));
    // PM2 starts at its 2015 strength, but does not end at today's.
    assert_eq!(reasons("PM2", Moderate, Strong), changed("PM2", Moderate, Strong));
}

#[test]
fn no_verdict_without_records_or_without_todays_evidence() {
    assert_eq!(rules().reevaluate(&[], &applied(&[("PM2", Supporting)])).verdict, None);
    assert_eq!(rules().reevaluate(&sketch_records(), &[]).verdict, None);
}

#[test]
fn contradicting_evidence_today_gives_no_verdict() {
    let r = rules().reevaluate(&sketch_records(), &applied(&[("PS3", Strong), ("BS3", Strong)]));
    assert_eq!(r.verdict, None);
}

#[test]
fn the_latest_record_is_the_one_with_the_latest_year() {
    // Entered out of order: the 2022 record is first.
    let records = vec![
        record("Lab B", 2022, Class::LikelyPathogenic, &[("PS3", Strong), ("PM1", Moderate)]),
        record("Lab A", 2019, Class::Vus, &[("PM1", Moderate)]),
    ];
    let today = applied(&[("PS3", Strong), ("PM1", Moderate)]);
    let r = rules().reevaluate(&records, &today);
    assert_eq!(r.verdict, Some(Verdict::Holds));
    assert!(r.reasons.is_empty());
}

#[test]
fn a_record_whose_class_does_not_match_its_own_evidence_is_flagged_and_gets_no_upgrade_verdict() {
    let records = vec![record("Lab A", 2020, Class::Pathogenic, &[("PM2", Supporting)])];
    let r = rules().reevaluate(&records, &applied(&[("PM2", Supporting), ("PS3", Strong)]));
    assert_eq!(r.records[0].consistency(), Consistency::Differs);
    assert_eq!(r.verdict, Some(Verdict::RecordInconsistent));
}

#[test]
fn a_record_that_was_right_under_the_2015_table_is_not_flagged() {
    // PVS1 + PM2 at Moderate: 10 points (Pathogenic) but the table says Likely pathogenic.
    let records = vec![record("Lab A", 2019, Class::LikelyPathogenic, &[("PVS1", VeryStrong), ("PM2", Moderate)])];
    let r = rules().reevaluate(&records, &[]);
    assert_eq!(r.records[0].consistency(), Consistency::Matches);
}

#[test]
fn the_same_evidence_with_a_different_method_is_not_an_upgrade() {
    // The record reported LP (2015 table). Today's points give P for the very same evidence.
    let evidence = [("PVS1", VeryStrong), ("PM1", Moderate)];
    let records = vec![record("Lab A", 2019, Class::LikelyPathogenic, &evidence)];
    let r = rules().reevaluate(&records, &applied(&evidence));
    assert!(r.reasons.is_empty());
    assert_eq!(r.today.as_ref().unwrap().points_class, Class::Pathogenic);
    assert_eq!(r.verdict, Some(Verdict::FrameworkDiffers));
}

#[test]
fn a_discouraged_criterion_still_counts_in_an_old_record_but_not_today() {
    let records = vec![record("Lab A", 2017, Class::LikelyPathogenic, &[("PS3", Strong), ("PP5", Strong)])];
    let r = rules().reevaluate(&records, &applied(&[("PS3", Strong), ("PP5", Strong)]));
    assert_eq!(r.records[0].assessment.as_ref().unwrap().total_points, 8);
    assert_eq!(r.today.as_ref().unwrap().total_points, 4);
    // Same evidence, so no reasons; the drop comes from PP5 no longer counting.
    assert!(r.reasons.is_empty());
    assert_eq!(r.verdict, Some(Verdict::FrameworkDiffers));
}

#[test]
fn a_changed_rule_set_is_a_reason() {
    let mut old = record("Lab A", 2020, Class::Vus, &[("PM2", Supporting)]);
    old.rule_set = Some(RuleSetRef { id: "acmg-amp-points".into(), version: "0.0.1".into(), sha256: None });
    let r = rules().reevaluate(&[old], &applied(&[("PM2", Supporting)]));
    assert!(matches!(r.reasons.as_slice(), [Reason::RuleSetChanged { .. }]));
}

#[test]
fn another_copy_of_the_same_rule_version_is_a_reason_that_says_so() {
    let today = applied(&[("PM2", Supporting)]);
    let mut old = record("Lab A", 2020, Class::Vus, &[("PM2", Supporting)]);
    old.rule_set = Some(RuleSetRef { sha256: Some("0".repeat(64)), ..rules().reference() });
    let r = rules().reevaluate(std::slice::from_ref(&old), &today);
    let [reason] = r.reasons.as_slice() else { panic!("one reason, not {:?}", r.reasons) };
    assert!(explain::reason_text(reason, "Lab A", rules()).contains("not identical"));

    old.rule_set = Some(RuleSetRef { sha256: None, ..rules().reference() });
    assert!(rules().reevaluate(&[old], &today).reasons.is_empty(), "an unknown copy is not a proven change");
}

#[test]
fn a_changed_rule_set_alone_is_not_an_upgrade() {
    // Same evidence and a different class: only the rules differ, so say so.
    let mut old = record("Lab A", 2020, Class::LikelyPathogenic, &[("PVS1", VeryStrong), ("PM1", Moderate)]);
    old.rule_set = Some(RuleSetRef { id: "acmg-amp-points".into(), version: "0.0.1".into(), sha256: None });
    let r = rules().reevaluate(&[old], &applied(&[("PVS1", VeryStrong), ("PM1", Moderate)]));
    assert!(matches!(r.reasons.as_slice(), [Reason::RuleSetChanged { .. }]));
    assert_eq!(r.verdict, Some(Verdict::FrameworkDiffers));
}

#[test]
fn contradictory_evidence_in_a_record_is_not_checked() {
    let records = vec![record("Lab A", 2020, Class::LikelyPathogenic, &[("PS3", Strong), ("BS3", Strong)])];
    let r = rules().reevaluate(&records, &[]);
    assert_eq!(r.records[0].consistency(), Consistency::NotChecked);
}

#[test]
fn a_changed_vus_tier_is_a_reason() {
    let mut r = rules().clone();
    for (tier, min) in r.vus_tiers.iter_mut().zip([4, 2, 0]) {
        tier.min_points = Some(min); // made-up numbers, for the test only
    }
    let mut old = record("Lab A", 2020, Class::Vus, &[("PP3", Supporting)]);
    old.reported_tier = Some("VUS-low".into());
    let result = r.reevaluate(&[old], &applied(&[("PP3", Supporting), ("PP4", Supporting), ("PM5", Moderate)]));
    assert!(result.reasons.contains(&Reason::TierChanged { from: "VUS-low".into(), to: "VUS-high".into() }));
}

#[test]
fn bad_evidence_in_one_record_does_not_hide_the_others() {
    let records = vec![
        record("Lab A", 2020, Class::Vus, &[("ZZ9", Supporting)]),
        record("Lab B", 2021, Class::Vus, &[("PM2", Supporting)]),
    ];
    let r = rules().reevaluate(&records, &applied(&[("PM2", Supporting)]));
    assert_eq!(r.records[0].assessment, Err(AssessError::UnknownCriterion("ZZ9".into())));
    assert!(r.records[1].assessment.is_ok());
    assert_eq!(r.records[0].consistency(), Consistency::NotChecked);
    assert_eq!(r.verdict, Some(Verdict::Holds));
}

#[test]
fn a_record_for_another_condition_is_never_the_one_compared() {
    let today = applied(&[("PS3", Strong), ("PM1", Moderate), ("PP3", Supporting)]);
    let records = [
        record("Lab A", 2019, Class::LikelyPathogenic, &[("PS3", Strong), ("PM1", Moderate), ("PP3", Supporting)]),
        // Newer, but classified for another disease (for example CBAVD, not cystic fibrosis).
        for_other_condition(record("Lab B", 2024, Class::Benign, &[("BS1", Strong), ("BS2", Strong)])),
    ];
    let re = rules().reevaluate(&records, &today);
    assert_eq!(re.latest_index, Some(0), "the latest record for the same condition");
    assert_eq!(re.verdict, Some(Verdict::Holds));
    assert_eq!(re.records[1].condition, ConditionMatch::Different);
}

#[test]
fn with_only_records_for_other_conditions_there_is_nothing_to_compare() {
    let today = applied(&[("PS3", Strong)]);
    let records = [for_other_condition(record("Lab B", 2024, Class::Benign, &[("BS1", Strong)]))];
    let re = rules().reevaluate(&records, &today);
    assert_eq!(re.latest_index, None);
    assert_eq!(re.verdict, Some(Verdict::DifferentCondition));
    assert!(re.reasons.is_empty());
}

#[test]
fn a_gene_link_that_is_not_established_lowers_today_and_says_why() {
    // Same evidence as the lab, but the curator says the gene-disease link is not
    // established: today is VUS (Richards 2015, genes of uncertain significance).
    let evidence = [("PS3", Strong), ("PM1", Moderate), ("PP3", Supporting)];
    let records = [record("Lab A", 2019, Class::LikelyPathogenic, &evidence)];
    let re = rules().reevaluate_in(&records, &applied(&evidence), GeneDecision::NotEstablished);
    assert_eq!(re.today.as_ref().unwrap().class(), Some(Class::Vus));
    assert!(re.reasons.contains(&Reason::GeneLinkNotEstablished));
    assert_eq!(re.verdict, Some(Verdict::DowngradeCandidate), "a fact changed, not the method");
    // Not decided is not "not established": the class stands, with the screen's note.
    let re = rules().reevaluate_in(&records, &applied(&evidence), GeneDecision::NotDecided);
    assert_eq!(re.verdict, Some(Verdict::Holds));
}

#[test]
fn a_chosen_report_for_this_condition_wins_over_the_latest_date() {
    let reports =
        [(crate::ReportDate::year(2022), ConditionMatch::Same), (crate::ReportDate::year(2019), ConditionMatch::Same)];
    assert_eq!(comparison_index(&reports, Some(1)), Some(1), "the curator may compare with an older report");
    assert_eq!(comparison_index(&reports, None), Some(0), "without a choice, the dated latest report");
}

#[test]
fn a_chosen_report_for_another_condition_is_ignored() {
    let reports = [
        (crate::ReportDate::year(2022), ConditionMatch::Same),
        (crate::ReportDate::year(2024), ConditionMatch::Different),
    ];
    assert_eq!(comparison_index(&reports, Some(1)), Some(0), "the other-condition report is never compared");
    assert_eq!(comparison_index(&reports, Some(7)), Some(0), "a choice past the end is ignored too");
}

#[test]
fn without_a_choice_dates_that_do_not_name_one_latest_report_give_none() {
    let overlapping =
        [(crate::ReportDate::year(2022), ConditionMatch::Same), (crate::ReportDate::year(2022), ConditionMatch::Same)];
    assert_eq!(comparison_index(&overlapping, None), None, "the same year does not say which came last");
    let unknown =
        [(crate::ReportDate::year(2022), ConditionMatch::Same), (crate::ReportDate::unknown(), ConditionMatch::Same)];
    assert_eq!(comparison_index(&unknown, None), None, "an unknown date is never guessed");
    assert_eq!(comparison_index(&unknown, Some(1)), Some(1), "the curator's choice settles it");
}

#[test]
fn a_report_with_an_unconfirmed_condition_is_still_compared_and_marked() {
    // Names differ without MONDO ids: the screen must flag it, the engine still compares it.
    let mut old = record("Lab A", 2020, Class::LikelyPathogenic, &[("PS3", Strong), ("PM1", Moderate)]);
    old.condition = ConditionMatch::Unknown;
    let today = applied(&[("PS3", Strong), ("PM1", Moderate)]);
    let re = rules().reevaluate(&[old], &today);
    assert_eq!(re.latest_index, Some(0));
    assert_eq!(re.records[0].condition, ConditionMatch::Unknown);
    assert_eq!(re.verdict, Some(Verdict::Holds));
}
