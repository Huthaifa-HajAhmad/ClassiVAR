//! Moving evidence saved under earlier rules onto today's rules. Every program that
//! opens a case uses this one copy, so a strength is lowered the same way everywhere.

use crate::assess::Applied;
use crate::model::Strength;
use crate::rules::{Criterion, RuleSet};

/// One thing that changed when evidence moved onto today's rules.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Change {
    /// The strength was above today's limit and was lowered to it.
    Lowered { code: String, to: Strength },
    /// The criterion is not in today's rules, so it was left out.
    Dropped(String),
    /// The criterion has a strength guide and no single answer fits the strength, so
    /// the curator must answer again. Picking one would invent a reason nobody gave.
    NeedsGuide(String),
    /// The criterion has a strength guide and the curator never gave an answer for this
    /// strength, so it was rebuilt: exactly one answer sets the strength. The curator should
    /// check it. A saved answer that still fits is kept and is not a change.
    GuideRebuilt(String),
    /// The criterion asks a gene-level question first (PVS1) and the evidence
    /// has no answer to it, so the curator must answer. It is never assumed.
    NeedsGeneLevel(String),
    /// The recorded strength has no allowed strength no stronger than it.
    UnsupportedStrength { code: String, strength: Strength },
}

/// Bring evidence onto today's rules: lower a strength above today's limit, leave
/// out a criterion that no longer exists, and keep or rebuild the guide answer.
/// A reason explains one strength, so it is dropped when the strength was lowered.
/// The changes are returned so the screen can say them; nothing is repaired silently.
pub fn carry_forward(rules: &RuleSet, list: &[Applied]) -> (Vec<Applied>, Vec<Change>) {
    let mut changes = Vec::new();
    let kept = list.iter().filter_map(|applied| carry_one(rules, applied, &mut changes)).collect();
    (kept, changes)
}

/// One criterion on today's rules, or None when it must be left out. What changed goes to `changes`.
fn carry_one(rules: &RuleSet, applied: &Applied, changes: &mut Vec<Change>) -> Option<Applied> {
    let code = &applied.code;
    let Some(criterion) = rules.criterion(code) else {
        changes.push(Change::Dropped(code.clone()));
        return None;
    };
    let Some(strength) = strength_today(rules, criterion, applied.strength) else {
        changes.push(Change::UnsupportedStrength { code: code.clone(), strength: applied.strength });
        return None;
    };
    if strength != applied.strength {
        changes.push(Change::Lowered { code: code.clone(), to: strength });
    }
    // An answer the rules no longer list counts as no answer.
    let level = applied.gene_level.as_deref().filter(|id| criterion.gene_level_option(id).is_some());
    if !criterion.gene_level.is_empty() && level.is_none() {
        changes.push(Change::NeedsGeneLevel(code.clone()));
        return None;
    }
    let mut situation = None;
    if !criterion.guide.is_empty() {
        let saved = applied.situation.as_deref().filter(|s| criterion.strength_for(s, level) == Some(strength));
        let Some(answer) = saved.or_else(|| criterion.unique_fit(strength, level)) else {
            changes.push(Change::NeedsGuide(code.clone()));
            return None;
        };
        if saved.is_none() {
            changes.push(Change::GuideRebuilt(code.clone()));
        }
        situation = Some(answer.to_string());
    }
    let reason = applied.reason.clone().filter(|_| strength == applied.strength);
    Some(Applied { code: code.clone(), strength, situation, gene_level: level.map(str::to_string), reason })
}

/// The recorded strength when today's rules allow it, or else the strongest allowed one below it.
fn strength_today(rules: &RuleSet, criterion: &Criterion, recorded: Strength) -> Option<Strength> {
    let allowed = criterion.allowed_strengths();
    if allowed.contains(&recorded) {
        return Some(recorded);
    }
    let limit = rules.magnitude(recorded);
    allowed.into_iter().filter(|s| rules.magnitude(*s) <= limit).max_by_key(|s| rules.magnitude(*s))
}

/// What to tell the curator after a case was opened. A guide answer that was kept is
/// not a change.
pub fn open_notes(changes: &[Change]) -> Vec<String> {
    changes
        .iter()
        .map(|change| match change {
            Change::Lowered { code, to } => format!("{code} lowered to {}.", to.label()),
            Change::Dropped(code) => format!("{code} (criterion no longer exists, dropped)"),
            Change::NeedsGuide(code) => format!("{code} needs its strength guide answered again."),
            Change::NeedsGeneLevel(code) => {
                format!("{code} needs its gene-level question answered (new in rules 0.14).")
            }
            Change::UnsupportedStrength { code, strength } => {
                format!("{code} at {} has no allowed strength no stronger than it.", strength.label())
            }
            Change::GuideRebuilt(code) => {
                format!("{code} had no saved strength-guide answer that fits. The only answer that fits was filled in; check it.")
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    fn carry(list: &[Applied]) -> (Vec<(String, Applied)>, Vec<Change>) {
        let (today, changes) = carry_forward(rules(), list);
        (today.into_iter().map(|item| (item.code.clone(), item)).collect(), changes)
    }

    #[test]
    fn old_evidence_is_brought_onto_todays_rules_not_rejected() {
        // PP3 VeryStrong is above today's cap; PVS1 VeryStrong without an answer
        // has two guide answers, so the criterion asks again instead of guessing.
        let (today, changes) = carry(&[
            Applied::new("PP3", Strength::VeryStrong),
            Applied::new("PVS1", Strength::VeryStrong).with_gene_level("established"),
        ]);
        let today: std::collections::BTreeMap<_, _> = today.into_iter().collect();
        assert_eq!(today["PP3"].strength, Strength::Strong, "today's cap lowers the saved strength");
        assert!(!today.contains_key("PVS1"), "an ambiguous guide answer is not guessed");
        assert_eq!(
            changes,
            vec![Change::Lowered { code: "PP3".into(), to: Strength::Strong }, Change::NeedsGuide("PVS1".into())]
        );
        assert_eq!(
            open_notes(&changes),
            vec!["PP3 lowered to Strong.".to_string(), "PVS1 needs its strength guide answered again.".to_string()]
        );
    }

    #[test]
    fn a_saved_guide_answer_that_the_rules_accept_is_kept_without_a_note() {
        let situation = rules().criterion("PVS1").unwrap().situation_for(Strength::Supporting).unwrap().to_string();
        // One entry with the saved answer, one without: the Supporting answer is
        // unique, so a missing answer is rebuilt as the same one.
        let (today, changes) = carry(&[
            Applied::new("PVS1", Strength::Supporting).with_gene_level("established"),
            Applied::guided("PVS1", Strength::Supporting, situation).with_gene_level("established"),
        ]);
        assert_eq!(today.len(), 2);
        assert!(today.iter().all(|(code, choice)| code == "PVS1" && choice.situation.is_some()));
        assert_eq!(changes, [Change::GuideRebuilt("PVS1".into())], "only the entry without an answer was rebuilt");
    }

    #[test]
    fn a_rebuilt_guide_answer_is_announced() {
        let (_, changes) = carry(&[Applied::new("PVS1", Strength::Supporting).with_gene_level("established")]);
        let notes = open_notes(&changes);
        assert_eq!(notes.len(), 1, "{changes:?}");
        assert!(notes[0].starts_with("PVS1") && notes[0].contains("check"), "{notes:?}");
    }

    #[test]
    fn a_saved_answer_is_kept_when_other_answers_give_the_same_strength() {
        let guide = &rules().criterion("PVS1").unwrap().guide;
        let answers: Vec<&str> =
            guide.iter().filter(|a| a.strength == Some(Strength::VeryStrong)).map(|a| a.id.as_str()).collect();
        assert!(answers.len() > 1, "the strength alone does not say which answer was given");
        for id in answers {
            let saved = Applied::guided("PVS1", Strength::VeryStrong, id).with_gene_level("established");
            assert_eq!(carry_forward(rules(), std::slice::from_ref(&saved)), (vec![saved], vec![]), "{id}");
        }
    }

    #[test]
    fn a_reason_is_kept_with_its_strength_and_dropped_when_the_strength_is_lowered() {
        let kept = Applied::new("PP3", Strength::Moderate).with_reason("REVEL 0.80");
        let lowered = Applied::new("PS1", Strength::VeryStrong).with_reason("high score");
        let (today, _) = carry(&[kept, lowered]);
        let today: std::collections::BTreeMap<_, _> = today.into_iter().collect();
        assert_eq!(today["PP3"].reason.as_deref(), Some("REVEL 0.80"));
        assert_eq!(today["PS1"].reason, None);
    }

    #[test]
    fn a_gapped_recorded_strength_is_never_upgraded_when_carried_forward() {
        // BP7 is recorded as Supporting or Strong, but an older/as-recorded
        // entry must not be moved to the stronger allowed choice.
        let (today, changes) = carry(&[Applied::new("BP7", Strength::Moderate)]);
        assert_eq!(today[0].1.strength, Strength::Supporting);
        assert!(matches!(&changes[0], Change::Lowered { code, to } if code == "BP7" && *to == Strength::Supporting));
    }

    #[test]
    fn everything_left_out_or_rebuilt_is_said_once_in_the_order_it_was_found() {
        let list = [
            Applied::new("PM2", Strength::Moderate),
            Applied::new("ZZ9", Strength::Strong),
            Applied::new("PVS1", Strength::VeryStrong),
        ];
        let (today, changes) = carry(&list);
        assert_eq!(today.iter().map(|(code, _)| code.as_str()).collect::<Vec<_>>(), ["PM2"]);
        let expected = [
            Change::Lowered { code: "PM2".into(), to: Strength::Supporting },
            Change::Dropped("ZZ9".into()),
            Change::NeedsGeneLevel("PVS1".into()),
        ];
        assert_eq!(changes, expected);
        assert_eq!(open_notes(&changes).len(), 3);
    }
}
