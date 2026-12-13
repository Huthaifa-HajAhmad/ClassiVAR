//! Fuzz entry points for the three places where ClassiVAR reads text it did
//! not write: a saved case file, a rule file and a variant as a person types it.
//!
//! Each entry point must never panic, whatever bytes it gets. It returns
//! whether the input was accepted, so the replay tests can check that edited
//! inputs still reach the code past the first check. libFuzzer (the
//! `fuzz_targets/` binaries) calls the same functions.

use classivar_core::{CaseFile, RuleSet, variant};

/// Reads a saved case the way the app does. A case that opens must save and
/// open again unchanged.
pub fn case_json(data: &[u8]) -> bool {
    let Ok(text) = std::str::from_utf8(data) else {
        return false;
    };
    let rules = RuleSet::builtin().expect("the built-in rules load");
    let Ok(case) = CaseFile::from_json(text, rules) else {
        return false;
    };
    let saved = CaseFile::from_json(&case.to_json(), rules).expect("a case the app saved opens again");
    assert_eq!(saved, case, "saving and opening a case again changed it");
    true
}

/// Reads a rule file the way the app does (`RuleSet::parse`).
pub fn rule_toml(data: &[u8]) -> bool {
    let Ok(text) = std::str::from_utf8(data) else {
        return false;
    };
    RuleSet::parse(text).is_ok()
}

/// Reads a variant as a person types it (`variant::parse`).
pub fn variant_notation(data: &[u8]) -> bool {
    let Ok(text) = std::str::from_utf8(data) else {
        return false;
    };
    variant::parse(text).is_ok()
}
