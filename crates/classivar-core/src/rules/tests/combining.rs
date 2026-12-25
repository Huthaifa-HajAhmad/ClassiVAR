//! The 2015 combining table in the rule file: what is in it, and the mistakes the loader refuses.

use super::*;

const TWO_STRONG: &str = "class = \"pathogenic\"\nneeds = { strong = 2 }\nsource = \"richards2015\"\n";

/// The built-in file with LF line endings on every platform, so a test may edit several lines at once.
fn text() -> String {
    BUILTIN.replace("\r\n", "\n")
}

fn with_edit(old: &str, new: &str) -> Result<RuleSet, RuleError> {
    assert!(text().contains(old), "the test text '{old}' is not in the rule file");
    RuleSet::parse(&text().replacen(old, new, 1))
}

fn table_problem(old: &str, new: &str) -> String {
    match with_edit(old, new) {
        Err(RuleError::BadCombiningTable(problem)) => problem,
        other => panic!("expected a combining table problem, got {:?}", other.map(|_| "valid rules")),
    }
}

#[test]
fn the_file_holds_the_eighteen_2015_rows_and_three_marked_additions() {
    let table = &RuleSet::builtin().unwrap().combining_table;
    let (added, original): (Vec<_>, Vec<_>) = table.iter().partition(|row| row.added_by.is_some());
    assert_eq!(original.len(), 18);
    assert!(original.iter().all(|row| row.source == "richards2015"));
    let added: Vec<_> = added.iter().map(|row| (row.added_by.as_deref().unwrap(), row.source.as_str())).collect();
    assert_eq!(
        added,
        [
            ("Tavtigian 2020 points", "tavtigian2020"),
            ("ClinGen 2020", "clingen-svi-pm2"),
            ("Pejaver 2022", "pejaver2022")
        ]
    );
}

#[test]
fn a_file_without_the_table_is_refused_instead_of_using_built_in_rows() {
    let text = text();
    let start = text.find("\n[[combining_table]]").unwrap();
    let last = text.rfind("[[combining_table]]").unwrap();
    let end = last + text[last..].find("\n\n").unwrap();
    let text = format!("{}{}", &text[..start], &text[end..]);
    let error = RuleSet::parse(&text).unwrap_err().to_string();
    assert!(error.contains("combining_table"), "{error}");
}

#[test]
fn a_row_must_ask_for_something_the_side_can_have() {
    assert!(table_problem("needs = { strong = 2 }", "needs = {}").contains("needs nothing"));
    assert!(table_problem("needs = { strong = 2 }", "needs = { strong = 0 }").contains("at least 1"));
    assert!(table_problem("needs = { strong = 2 }", "needs = { stand_alone = 1 }").contains("more criteria"));
    assert!(table_problem("needs = { stand_alone = 1 }", "needs = { very_strong = 1 }").contains("more criteria"));
}

#[test]
fn a_row_may_not_give_vus_or_appear_twice() {
    let vus = TWO_STRONG.replace("\"pathogenic\"", "\"vus\"");
    assert!(table_problem(TWO_STRONG, &vus).contains("VUS"));
    let twice = format!("{TWO_STRONG}\n[[combining_table]]\n{TWO_STRONG}");
    assert!(table_problem(TWO_STRONG, &twice).contains("twice"));
}

#[test]
fn each_side_must_list_its_strongest_class_first() {
    // The first met row on a side gives that side's class, so the order matters.
    let weaker = TWO_STRONG.replace("\"pathogenic\"", "\"likely_pathogenic\"");
    assert!(table_problem(TWO_STRONG, &weaker).contains("strongest class first"));
}

#[test]
fn every_class_except_vus_needs_a_row() {
    let text = text().replace("class = \"likely_benign\"\nneeds", "class = \"benign\"\nneeds");
    assert!(matches!(RuleSet::parse(&text), Err(RuleError::BadCombiningTable(p)) if p.contains("Likely benign")));
}

#[test]
fn an_added_row_names_who_added_it_and_every_row_has_a_listed_source() {
    assert!(table_problem("added_by = \"ClinGen 2020\"", "added_by = \" \"").contains("added_by"));
    let unknown = TWO_STRONG.replace("richards2015", "nobody");
    assert!(
        matches!(with_edit(TWO_STRONG, &unknown), Err(RuleError::UnknownSource { source_id, .. }) if source_id == "nobody")
    );
}

#[test]
fn a_row_may_not_ask_for_more_criteria_than_can_hold_the_strength() {
    // Only BA1 can be stand-alone, so two can never be met.
    assert!(table_problem("needs = { stand_alone = 1 }", "needs = { stand_alone = 2 }").contains("more criteria"));
    assert!(table_problem("needs = { strong = 2 }", "needs = { strong = 100000 }").contains("more criteria"));
}

#[test]
fn additions_with_the_same_needs_on_opposite_sides_are_signed_separately() {
    let added = "[[combining_table]]\nclass = \"likely_pathogenic\"\nneeds = { moderate = 1 }\nadded_by = \"A panel\"\nsource = \"richards2015\"\n\n";
    let first_benign = "[[combining_table]]\nclass = \"benign\"\n";
    let rules = with_edit(first_benign, &format!("{added}{first_benign}")).unwrap();
    let ids: Vec<_> = rules.review_items().into_iter().map(|item| item.id).collect();
    let unique: std::collections::HashSet<_> = ids.iter().collect();
    assert_eq!(unique.len(), ids.len(), "one sign-off must never cover two entries");
}
