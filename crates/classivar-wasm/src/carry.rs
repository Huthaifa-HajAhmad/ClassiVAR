//! Carry forward saved `today` evidence onto the active rule set when opening a case.

use classivar_core::{Applied, CaseFile, Criterion, RuleSet, Strength};

use crate::dto::OpenedCaseDto;

enum CarryOutcome {
    Kept(Applied),
    Note(String),
}

fn pick_strength(
    rules: &RuleSet,
    criterion: &Criterion,
    applied: &Applied,
) -> Result<(Strength, Option<String>), String> {
    let allowed = criterion.allowed_strengths();
    if allowed.contains(&applied.strength) {
        return Ok((applied.strength, None));
    }
    let applied_points = rules.magnitude(applied.strength);
    let lowered =
        allowed.iter().copied().filter(|s| rules.magnitude(*s) <= applied_points).max_by_key(|s| rules.magnitude(*s));
    match lowered {
        Some(to) => Ok((to, Some(format!("{} lowered to {}.", applied.code, to.label())))),
        None => Err(format!(
            "{} at {} has no allowed strength no stronger than it.",
            applied.code,
            applied.strength.label()
        )),
    }
}

fn pick_situation(
    criterion: &Criterion,
    strength: Strength,
    level: Option<&str>,
    saved: Option<&str>,
) -> Option<String> {
    if criterion.guide.is_empty() {
        return Some(String::new());
    }
    let kept = saved.filter(|id| criterion.strength_for(id, level) == Some(strength));
    kept.or_else(|| criterion.unique_fit(strength, level)).map(str::to_string)
}

fn carry_one(rules: &RuleSet, applied: &Applied) -> (CarryOutcome, Option<String>) {
    let Some(criterion) = rules.criterion(&applied.code) else {
        return (CarryOutcome::Note(format!("{} (criterion no longer exists, dropped)", applied.code)), None);
    };
    let (strength, lowered_note) = match pick_strength(rules, criterion, applied) {
        Ok(pair) => pair,
        Err(note) => return (CarryOutcome::Note(note), None),
    };
    let level = applied.gene_level.as_deref().filter(|id| criterion.gene_level_option(id).is_some());
    if !criterion.gene_level.is_empty() && level.is_none() {
        let note = format!("{} needs its gene-level question answered (new in rules 0.14).", applied.code);
        return (CarryOutcome::Note(note), lowered_note);
    }
    let situation = match pick_situation(criterion, strength, level, applied.situation.as_deref()) {
        Some(_) if criterion.guide.is_empty() => None,
        Some(id) => Some(id),
        None => {
            return (
                CarryOutcome::Note(format!("{} needs its strength guide answered again.", applied.code)),
                lowered_note,
            );
        }
    };
    let reason = applied.reason.clone().filter(|_| strength == applied.strength);
    let kept =
        Applied { code: applied.code.clone(), strength, situation, gene_level: level.map(str::to_string), reason };
    (CarryOutcome::Kept(kept), lowered_note)
}

/// Parse a saved case and bring its `today` evidence onto `rules`, returning any notes for the curator.
pub(crate) fn open_case_with_carry_forward(rules: &RuleSet, text: &str) -> Result<OpenedCaseDto, String> {
    let mut case = CaseFile::from_json(text, rules).map_err(|error| error.to_string())?;
    let mut today = Vec::with_capacity(case.today.len());
    let mut notes = Vec::new();
    for item in &case.today {
        let (outcome, lowered) = carry_one(rules, item);
        if let Some(note) = lowered {
            notes.push(note);
        }
        match outcome {
            CarryOutcome::Kept(kept) => today.push(kept),
            CarryOutcome::Note(note) => notes.push(note),
        }
    }
    case.today = today;
    case.check(rules).map_err(|error| error.to_string())?;
    let case_file = serde_json::to_value(&case).map_err(|error| error.to_string())?;
    Ok(OpenedCaseDto { case_file, notes })
}
