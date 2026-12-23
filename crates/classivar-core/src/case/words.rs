//! The short texts of the guided review, shared by the desktop and the browser.

use super::Progress;
use crate::rules::{Hint, RuleSet};

/// "variant-type" as a reader sees it: "Variant type".
pub fn step_name(id: &str) -> String {
    answer_label(&id.replace('-', " "))
}

/// A fact's answer with a capital first letter: "missense" becomes "Missense".
pub fn answer_label(answer: &str) -> String {
    let mut chars = answer.chars();
    chars.next().map(|first| first.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

/// A hint's short label: its fact and answer, then the first author of its source,
/// such as "Consequence: Missense · Richards S, et al".
pub fn hint_note(rules: &RuleSet, hint: &Hint) -> String {
    let source = rules
        .source(&hint.source)
        .map(|s| s.citation.split('.').next().unwrap_or(&s.citation).trim())
        .unwrap_or(&hint.source);
    format!("{}: {} · {}", step_name(&hint.fact), answer_label(&hint.answer), source)
}

/// "2 of 3 reviewed", with the deferred ones named so that a full count is not read
/// as a finished review; "Reference only" for a step with nothing to review.
pub fn progress_words(progress: Progress) -> String {
    let Progress { reviewed, deferred, total } = progress;
    match (total, deferred) {
        (0, _) => "Reference only".to_string(),
        (_, 0) => format!("{reviewed} of {total} reviewed"),
        _ => format!("{reviewed} of {total} reviewed, {deferred} deferred"),
    }
}

/// Join one or more criterion codes in plain prose: "PM2", "BA1 and BS1", "A, B and C".
pub fn join_codes(codes: &[&str]) -> String {
    match codes {
        [] => String::new(),
        [only] => (*only).to_string(),
        [a, b] => format!("{a} and {b}"),
        [most @ .., last] => format!("{} and {last}", most.join(", ")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_step_is_named_from_its_id_and_counts_what_is_reviewed() {
        assert_eq!(step_name("variant-type"), "Variant type");
        assert_eq!(step_name("de-novo"), "De novo");
        assert_eq!(answer_label("in-frame indel"), "In-frame indel");
        let words = |reviewed, deferred, total| progress_words(Progress { reviewed, deferred, total });
        assert_eq!(words(2, 0, 3), "2 of 3 reviewed");
        assert_eq!(words(3, 1, 3), "3 of 3 reviewed, 1 deferred");
        assert_eq!(words(0, 0, 0), "Reference only");
    }

    #[test]
    fn codes_are_joined_as_prose() {
        assert_eq!(join_codes(&[]), "");
        assert_eq!(join_codes(&["PM2"]), "PM2");
        assert_eq!(join_codes(&["BA1", "BS1"]), "BA1 and BS1");
        assert_eq!(join_codes(&["BA1", "BS1", "BS2"]), "BA1, BS1 and BS2");
    }
}
