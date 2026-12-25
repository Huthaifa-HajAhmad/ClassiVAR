//! Open a saved case and bring its `today` evidence onto the active rules.

use classivar_core::carry::{carry_forward, open_notes};
use classivar_core::{CaseFile, RuleSet};

use crate::dto::OpenedCaseDto;

/// Parse a saved case, move its `today` evidence onto `rules`, and say what changed.
pub(crate) fn open_case_with_carry_forward(rules: &RuleSet, text: &str) -> Result<OpenedCaseDto, String> {
    let mut case = CaseFile::from_json(text, rules).map_err(|error| error.to_string())?;
    let (today, changes) = carry_forward(rules, &case.today);
    case.today = today;
    case.check(rules).map_err(|error| error.to_string())?;
    let case_file = serde_json::to_value(&case).map_err(|error| error.to_string())?;
    Ok(OpenedCaseDto {
        case_file,
        notes: open_notes(&changes),
        rules_note: case.rule_set.note(&rules.reference()),
        rules_differ: case.rule_match(rules).differs(),
    })
}
