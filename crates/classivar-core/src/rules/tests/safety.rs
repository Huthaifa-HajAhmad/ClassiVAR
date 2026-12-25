//! The double-counting pairs and the safety rules in the rule file.

use super::*;
use crate::assess::{Applied, Assessment, TodayLimits, Warning};
use crate::case::GeneDecision;

fn problem(result: Result<RuleSet, RuleError>) -> String {
    result.map(|_| "valid rules").expect_err("the loader must refuse this file").to_string()
}

#[test]
fn the_warning_for_a_double_counted_pair_comes_from_the_rule_file() {
    let reason = "One family observation is PP4 or PS4, not both (ClinGen 2024).";
    let rules = edited(reason, "Edited reason.").unwrap();
    let result =
        rules.assess(&[Applied::new("PP4", Strength::Supporting), Applied::new("PS4", Strength::Supporting)]).unwrap();
    let warned = result.warnings.iter().any(|w| {
        matches!(w, Warning::DoubleCounted { a, b, reason } if a == "PP4" && b == "PS4" && reason.starts_with("Edited reason."))
    });
    assert!(warned, "{:?}", result.warnings);
}

#[test]
fn the_built_in_file_lists_the_five_pairs_and_marks_the_one_no_paper_states() {
    let pairs = &RuleSet::builtin().unwrap().double_counted_pairs;
    let names: Vec<_> = pairs.iter().map(|p| (p.a.as_str(), p.b.as_str(), p.program_choice)).collect();
    assert_eq!(
        names,
        [
            ("PVS1", "PP3", false),
            ("PVS1", "PS3", false),
            ("PS1", "PM5", true),
            ("PS2", "PM6", false),
            ("PP4", "PS4", false)
        ]
    );
}

#[test]
fn a_double_counted_pair_names_two_known_criteria_once_with_a_reason() {
    let pair = "[[double_counted_pairs]]\na = \"PP4\"\nb = \"PS4\"\n";
    let changed = |to: &str| problem(edited(pair, &format!("[[double_counted_pairs]]\n{to}")));
    assert!(changed("a = \"PP4\"\nb = \"PP4\"\n").contains("PP4/PP4"));
    assert!(changed("a = \"PP4\"\nb = \"PX9\"\n").contains("PP4/PX9"));
    // The same pair in the other order is still the same pair.
    assert!(changed("a = \"PM6\"\nb = \"PS2\"\n").contains("PM6/PS2"));
    let empty = with_line_replaced("reason = \"One family observation", "reason = \" \"");
    assert!(problem(empty).contains("PP4/PS4"));
}

#[test]
fn a_file_without_the_pairs_or_the_safety_rules_is_refused() {
    for section in ["double_counted_pairs", "safety_rules"] {
        let renamed = BUILTIN.replace(&format!("\n[[{section}]]"), "\n[[renamed]]");
        assert!(RuleSet::parse(&renamed).is_err(), "{section}");
        let mut value: toml::Table = BUILTIN.parse().unwrap();
        value.remove(section).unwrap();
        assert!(problem(RuleSet::parse(&value.to_string())).contains(section));
    }
}

#[test]
fn the_file_must_describe_every_safety_rule_exactly_once() {
    let id = "id = \"both_sides_met\"";
    assert!(problem(edited(id, "id = \"doubtful_gene_link\"")).contains("doubtful_gene_link"), "one rule twice");
    assert!(edited(id, "id = \"a_new_rule\"").is_err(), "the program has no such rule");

    let mut value: toml::Table = BUILTIN.parse().unwrap();
    value["safety_rules"].as_array_mut().unwrap().pop();
    assert!(problem(RuleSet::parse(&value.to_string())).contains("both_sides_met"), "one rule missing");
}

#[test]
fn a_safety_rule_needs_words_and_a_listed_source() {
    let mut value: toml::Table = BUILTIN.parse().unwrap();
    value["safety_rules"][0]["text"] = " ".into();
    assert!(problem(RuleSet::parse(&value.to_string())).contains("doubtful_gene_link"));
    value["safety_rules"][0]["text"] = "Words.".into();
    value["safety_rules"][0]["source"] = "nobody".into();
    assert!(problem(RuleSet::parse(&value.to_string())).contains("nobody"));
}

/// The file only describes these rules; the program applies them. So each
/// description is held against what the program does. A new rule does not compile
/// here until it has its own case.
#[test]
fn the_program_does_what_each_described_safety_rule_says() {
    let rules = RuleSet::builtin().unwrap();
    let strong = |codes: &[&str]| codes.iter().map(|code| Applied::new(*code, Strength::Strong)).collect::<Vec<_>>();
    let scored = |evidence: &[Applied]| -> Assessment { rules.assess(evidence).unwrap() };
    let ba1 = || Applied::new("BA1", Strength::StandAlone);
    for rule in &rules.safety_rules {
        match rule.id {
            SafetyRuleId::DoubtfulGeneLink => {
                let evidence = strong(&["PS1", "PS3", "PS4"]);
                assert_eq!(scored(&evidence).class(), Some(Class::Pathogenic));
                let doubtful = TodayLimits { gene: GeneDecision::NotEstablished, ..TodayLimits::default() };
                assert_eq!(rules.assess_today(&evidence, doubtful).unwrap().class(), Some(Class::Vus));
                let benign = strong(&["BS1", "BS2"]);
                assert_eq!(rules.assess_today(&benign, doubtful).unwrap().class(), Some(Class::Benign));
            }
            SafetyRuleId::StandAloneBenign => {
                let against = Applied::new("PM1", Strength::Moderate);
                assert_eq!(scored(&[ba1(), against]).class(), Some(Class::Benign));
            }
            SafetyRuleId::StandAloneBenignConflict => {
                // PVS1 alone meets no pathogenic row, but its points reach Likely pathogenic.
                let guide = rules.criterion("PVS1").unwrap().situation_for(Strength::VeryStrong).unwrap();
                let pvs1 = Applied::guided("PVS1", Strength::VeryStrong, guide).with_gene_level("established");
                assert_eq!(scored(std::slice::from_ref(&pvs1)).table_rows, []);
                assert_eq!(scored(&[pvs1, ba1()]).class(), None);
            }
            SafetyRuleId::Ba1Exception => {
                let listed = TodayLimits { on_ba1_exception_list: true, ..TodayLimits::default() };
                assert_eq!(rules.assess_today(&[ba1()], listed).unwrap().class(), None);
                let without_ba1 = strong(&["BS1", "BS2"]);
                assert_eq!(rules.assess_today(&without_ba1, listed).unwrap().class(), Some(Class::Benign));
            }
            SafetyRuleId::BothSidesMet => {
                assert_eq!(scored(&strong(&["PS1", "PS2", "PS3", "PS4", "BS1", "BS2"])).class(), None);
                let balanced = scored(&strong(&["PS1", "PS3", "BS1", "BS2"]));
                assert!(balanced.both_sides_met);
                assert_eq!(balanced.class(), Some(Class::Vus), "points that give VUS already say uncertain");
            }
        }
    }
}
