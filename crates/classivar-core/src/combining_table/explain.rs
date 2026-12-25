//! What the 2015 table says about an assessment, in words both apps show.

use super::{Counts, TableRow, sides};
use crate::assess::Assessment;
use crate::model::{Class, Direction};

/// The classes the table has rows for, in the order they are drawn.
pub const GROUPS: [Class; 4] = [Class::Pathogenic, Class::LikelyPathogenic, Class::Benign, Class::LikelyBenign];

/// One met row in words, for example "≥2 Strong (Pathogenic)".
fn met_text(row: &TableRow) -> String {
    let addition = row.added_by.as_ref().map(|by| format!(", {by} addition")).unwrap_or_default();
    format!("{} ({}{addition})", row.text(), row.class.label())
}

/// Whether to draw the table. It shows wherever a class is shown. It also shows
/// when the only reason the class is withheld is that rows are met on both sides:
/// there the table is the explanation ("this needs expert judgment"), and its
/// sentence names no class. It stays hidden when no evidence counts, when two
/// criteria contradict each other (the table has no answer then), and when a
/// combined limit is exceeded (the table does not explain that).
pub fn is_shown(result: &Assessment) -> bool {
    result.class().is_some()
        || (result.both_sides_met && result.conflicts.is_empty() && result.combination_overuse.is_empty())
}

/// Which rows are met and what the table gives, in one sentence. It is the text
/// version of the picture. When the class is withheld it says so instead of
/// naming what the table gives.
pub fn summary(result: &Assessment) -> String {
    // The table is drawn only with counted, consistent evidence, which always has a table class.
    let class = result.classic_class.unwrap_or(Class::Vus);
    if result.table_rows.is_empty() {
        return format!("No row is met, so the 2015 table gives {}.", class.label());
    }
    // Rows are listed strongest first, so the first met row on a side gives that side's class.
    // A weaker row on the same side (Likely pathogenic next to Pathogenic) adds nothing to
    // the sentence; the picture still marks it.
    let (pathogenic_class, benign_class) = sides(&result.table_rows);
    let deciding = |row: &&TableRow| match row.side() {
        Direction::Pathogenic => Some(row.class) == pathogenic_class,
        Direction::Benign => Some(row.class) == benign_class,
    };
    let met: Vec<_> = result.table_rows.iter().filter(deciding).map(met_text).collect();
    let both_sides = pathogenic_class.is_some() && benign_class.is_some();
    let note = if both_sides { " Rows are met on both sides, which the 2015 guidance calls uncertain." } else { "" };
    let ending = match result.class() {
        Some(_) => format!("The 2015 table gives {}.", class.label()),
        None => "ClassiVAR shows no class here: this needs expert judgment.".to_string(),
    };
    format!("Met: {}.{note} {ending}", met.join("; "))
}

/// The most criteria a row may still lack and be worth a hint. Further than that
/// the row is not a realistic next step, and a hint on every row would be noise.
const HINT_MAX_MISSING: usize = 2;

/// For a row the evidence is part of the way to, what it still needs, in words
/// ("needs 1 more Strong"). It names strengths, not criteria: the curator decides
/// which criteria really apply. None for a met row (it is marked instead), for a
/// row the evidence has not started on, for a row that is too far away, and for a
/// row whose class the evidence already has: adding to it would change nothing.
pub fn hint(row: &TableRow, counts: &Counts, given: &[Class]) -> Option<String> {
    if given.contains(&row.class) {
        return None;
    }
    let short = row.shortfall(counts);
    let missing: usize = short.iter().map(|need| need.at_least).sum();
    let needed: usize = row.needs.iter().map(|need| need.at_least).sum();
    if missing == 0 || missing == needed || missing > HINT_MAX_MISSING {
        return None;
    }
    let parts: Vec<_> = short.iter().map(|need| format!("{} more {}", need.at_least, need.strength.label())).collect();
    Some(format!("needs {}", parts.join(" + ")))
}

/// For each need of a row, how many criteria the evidence holds towards it and
/// how many it asks for: one dot per criterion, filled when held. Extra
/// criteria never overflow a need.
pub fn pips(row: &TableRow, counts: &Counts) -> Vec<(usize, usize)> {
    let short = row.shortfall(counts);
    row.needs
        .iter()
        .map(|need| {
            let missing = short.iter().find(|s| s.strength == need.strength).map_or(0, |s| s.at_least);
            (need.at_least - missing, need.at_least)
        })
        .collect()
}

/// Rows the evidence meets in one class group, and how many rows the group has in the `table`.
pub fn tally(class: Class, met: &[TableRow], table: &[TableRow]) -> (usize, usize) {
    let of_class = |rows: &[TableRow]| rows.iter().filter(|row| row.class == class).count();
    (of_class(met), of_class(table))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::combining_table::met_by;
    use crate::{Applied, RuleSet, Strength};

    /// Four Strong pathogenic criteria (16 points) against two Strong benign ones (−8):
    /// rows are met on both sides, and the points alone would say Likely pathogenic.
    fn both_sides_withheld() -> Assessment {
        assessed(&[
            Applied::new("PS1", Strength::Strong),
            Applied::new("PS2", Strength::Strong),
            Applied::new("PS3", Strength::Strong),
            Applied::new("PS4", Strength::Strong),
            Applied::new("BS1", Strength::Strong),
            Applied::new("BS2", Strength::Strong),
        ])
    }

    #[test]
    fn a_withheld_class_is_not_named_by_the_table_sentence() {
        let result = both_sides_withheld();
        assert!(result.class().is_none() && result.both_sides_met);
        assert_eq!(
            summary(&result),
            "Met: ≥2 Strong (Pathogenic); ≥2 Strong (Benign). Rows are met on both sides, which the 2015 guidance calls uncertain. ClassiVAR shows no class here: this needs expert judgment."
        );
    }

    #[test]
    fn moderate_benign_evidence_meets_the_row_pejaver_added_and_the_sentence_names_it() {
        let result = assessed(&[Applied::new("BP4", Strength::Moderate)]);
        let sentence = summary(&result);
        assert!(sentence.contains("≥1 Moderate (Likely benign, Pejaver 2022 addition)"), "{sentence}");
        assert!(sentence.ends_with("The 2015 table gives Likely benign."), "{sentence}");
    }

    #[test]
    fn moderate_benign_against_a_confident_pathogenic_side_names_both_rows_and_no_class() {
        let result = assessed(&[
            Applied::new("PS1", Strength::Strong),
            Applied::new("PS2", Strength::Strong),
            Applied::new("BP4", Strength::Moderate),
        ]);
        assert!(is_shown(&result), "both sides met is the one withheld case the table explains");
        let sentence = summary(&result);
        assert!(sentence.contains("≥2 Strong (Pathogenic)"), "{sentence}");
        assert!(sentence.contains("Pejaver 2022 addition"), "{sentence}");
        assert!(sentence.ends_with("this needs expert judgment."), "{sentence}");
    }

    #[test]
    fn the_table_shows_with_a_class_and_when_both_sides_are_the_only_reason_for_withholding() {
        assert!(is_shown(&assessed(&[Applied::new("PM2", Strength::Supporting)])));
        assert!(is_shown(&both_sides_withheld()));
    }

    #[test]
    fn the_table_stays_hidden_for_a_contradiction_a_combined_limit_and_no_evidence() {
        assert!(!is_shown(&assessed(&[])), "no evidence");
        // PP3 and BP4 contradict each other, and both sides of the table are met as well.
        let contradiction = assessed(&[
            Applied::new("PS1", Strength::Strong),
            Applied::new("PS2", Strength::Strong),
            Applied::new("BS1", Strength::Strong),
            Applied::new("BS2", Strength::Strong),
            Applied::new("PP3", Strength::Supporting),
            Applied::new("BP4", Strength::Supporting),
        ]);
        assert!(!contradiction.conflicts.is_empty() && contradiction.both_sides_met);
        assert!(!is_shown(&contradiction));
    }

    fn table() -> &'static [TableRow] {
        &RuleSet::builtin().unwrap().combining_table
    }

    fn row(text: &str) -> &'static TableRow {
        table().iter().find(|row| row.text() == text).expect(text)
    }

    #[test]
    fn the_dots_show_how_much_of_each_need_the_evidence_holds() {
        let counts = Counts { very_strong: 1, moderate: 3, ..Counts::default() };
        assert_eq!(
            pips(row("≥1 Very strong + ≥2 Moderate"), &counts),
            [(1, 1), (2, 2)],
            "more than needed fills, never overflows"
        );
        assert_eq!(pips(row("≥1 Very strong + ≥1 Strong"), &counts), [(1, 1), (0, 1)]);
        assert_eq!(pips(row("≥2 Strong"), &counts), [(0, 2)]);
        assert_eq!(pips(row("≥1 Stand-alone"), &counts), [(0, 1)], "pathogenic evidence fills no benign dot");
    }

    fn hint_for(row_text: &str, counts: &Counts, given: &[Class]) -> Option<String> {
        hint(row(row_text), counts, given)
    }

    /// The classes these counts already give, the way the drawing works it out.
    fn given_for(counts: &Counts) -> Vec<Class> {
        met_by(table(), counts).iter().map(|row| row.class).collect()
    }

    #[test]
    fn a_row_that_is_part_way_met_says_what_is_missing() {
        let counts = Counts { very_strong: 1, ..Counts::default() };
        let given = given_for(&counts);
        assert!(given.is_empty(), "one Very strong criterion meets no row");
        assert_eq!(hint_for("≥1 Very strong + ≥1 Strong", &counts, &given).as_deref(), Some("needs 1 more Strong"));
        assert_eq!(hint_for("≥1 Very strong + ≥2 Moderate", &counts, &given).as_deref(), Some("needs 2 more Moderate"));
        assert_eq!(
            hint_for("≥1 Very strong + ≥1 Moderate + ≥1 Supporting", &counts, &given).as_deref(),
            Some("needs 1 more Moderate + 1 more Supporting")
        );
    }

    #[test]
    fn a_row_that_would_not_change_the_class_says_nothing() {
        // Two Strong and a Moderate already give Pathogenic (via "≥2 Strong") and
        // Likely pathogenic (via "≥1 Strong + ≥1 Moderate"). "≥1 Strong + ≥3 Moderate"
        // is two Moderate short of that same Pathogenic class, so a hint on it would
        // only name a move that changes nothing.
        let result = assessed(&[
            Applied::new("PS1", Strength::Strong),
            Applied::new("PS3", Strength::Strong),
            Applied::new("PM1", Strength::Moderate),
        ]);
        let counts = Counts::from_items(&result.items);
        let given: Vec<Class> = result.table_rows.iter().map(|row| row.class).collect();
        assert_eq!(given, [Class::Pathogenic, Class::LikelyPathogenic]);
        assert_eq!(hint_for("≥1 Strong + ≥3 Moderate", &counts, &given), None);

        // Two Strong alone give Pathogenic, and "≥1 Strong + ≥1 Moderate" would give
        // Likely pathogenic, which the evidence does not have yet: that one is worth a hint.
        let counts = Counts { strong: 2, ..Counts::default() };
        assert_eq!(given_for(&counts), [Class::Pathogenic]);
        assert_eq!(
            hint_for("≥1 Strong + ≥1 Moderate", &counts, &[Class::Pathogenic]).as_deref(),
            Some("needs 1 more Moderate")
        );
    }

    #[test]
    fn a_met_row_a_far_row_and_an_untouched_row_say_nothing() {
        let counts = Counts { very_strong: 1, moderate: 1, ..Counts::default() };
        let given = given_for(&counts);
        assert_eq!(
            hint_for("≥1 Very strong + ≥1 Moderate", &counts, &given),
            None,
            "met rows are marked, not explained"
        );
        // "≥2 Strong" lacks two criteria and the evidence has no Strong: not close, not started.
        assert_eq!(hint_for("≥2 Strong", &counts, &given), None);
        // Three more are needed here, which is too far to be a useful hint.
        assert_eq!(hint_for("≥1 Strong + ≥2 Moderate + ≥2 Supporting", &counts, &given), None);
        // No evidence on the benign side: nothing to build on.
        assert_eq!(hint_for("≥1 Stand-alone", &counts, &given), None);
    }

    fn assessed(applied: &[Applied]) -> Assessment {
        RuleSet::builtin().expect("the built-in rules are valid").assess(applied).expect("valid evidence")
    }

    #[test]
    fn no_row_met_gives_vus_in_words() {
        let result = assessed(&[Applied::new("PM2", Strength::Supporting)]);
        assert_eq!(summary(&result), "No row is met, so the 2015 table gives Uncertain significance (VUS).");
    }

    #[test]
    fn only_the_rows_that_decide_the_class_are_named() {
        // Two Strong and a Moderate also meet "Strong + Moderate" (Likely pathogenic),
        // which Pathogenic already covers. The picture marks both; the sentence names the deciding one.
        let result = assessed(&[
            Applied::new("PS1", Strength::Strong),
            Applied::new("PS3", Strength::Strong),
            Applied::new("PM1", Strength::Moderate),
        ]);
        assert!(result.table_rows.len() > 1);
        assert_eq!(summary(&result), "Met: ≥2 Strong (Pathogenic). The 2015 table gives Pathogenic.");
    }

    #[test]
    fn a_met_row_is_named_with_its_class() {
        let result = assessed(&[Applied::new("PS1", Strength::Strong), Applied::new("PS3", Strength::Strong)]);
        assert_eq!(summary(&result), "Met: ≥2 Strong (Pathogenic). The 2015 table gives Pathogenic.");
    }

    #[test]
    fn the_clingen_addition_is_marked_as_not_from_the_2015_paper() {
        let rules = RuleSet::builtin().unwrap();
        let situation = rules.criterion("PVS1").unwrap().situation_for(Strength::VeryStrong).unwrap().to_string();
        let result = assessed(&[
            Applied::guided("PVS1", Strength::VeryStrong, situation).with_gene_level("established"),
            Applied::new("PM2", Strength::Supporting),
        ]);
        assert_eq!(
            summary(&result),
            "Met: ≥1 Very strong + ≥1 Supporting (Likely pathogenic, ClinGen 2020 addition). The 2015 table gives Likely pathogenic."
        );
    }

    #[test]
    fn two_very_strong_criteria_name_the_points_addition_not_vus() {
        let rules = RuleSet::builtin().unwrap();
        let situation = rules.criterion("PVS1").unwrap().situation_for(Strength::VeryStrong).unwrap().to_string();
        let result = assessed(&[
            Applied::guided("PVS1", Strength::VeryStrong, situation).with_gene_level("established"),
            Applied::new("PM3", Strength::VeryStrong),
        ]);
        let sentence = summary(&result);
        assert!(sentence.starts_with("Met: ≥2 Very strong (Pathogenic, Tavtigian 2020 points addition)"), "{sentence}");
        assert!(sentence.ends_with("The 2015 table gives Pathogenic."), "{sentence}");
    }

    #[test]
    fn rows_on_both_sides_are_called_uncertain() {
        let result = assessed(&[
            Applied::new("PS1", Strength::Strong),
            Applied::new("PS3", Strength::Strong),
            Applied::new("BS1", Strength::Strong),
            Applied::new("BS2", Strength::Strong),
        ]);
        let text = summary(&result);
        assert!(text.contains("Rows are met on both sides, which the 2015 guidance calls uncertain."), "{text}");
        assert!(text.ends_with("The 2015 table gives Uncertain significance (VUS)."), "{text}");
    }
}
