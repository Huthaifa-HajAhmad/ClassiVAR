//! Review notes are separate from counted evidence. Missing decisions mean
//! not yet reviewed; applying a criterion is recorded only in today's evidence.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::{Applied, CaseError};
use crate::rules::RuleSet;

/// Most decisions, and most fact answers, a case file may hold.
pub const MAX_REVIEW_ENTRIES: usize = 300;
/// Longest criterion code or fact id.
pub const MAX_REVIEW_NAME_CHARS: usize = 80;
/// Longest answer to a fact question.
pub const MAX_REVIEW_ANSWER_CHARS: usize = 300;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum ReviewDecision {
    DoesNotApply,
    Deferred,
}

pub const MAX_OBSERVATIONS: usize = 100;
pub const MAX_OBSERVATION_CHARS: usize = 2000;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum Origin {
    #[default]
    Unknown,
    Documented,
    Reconstructed,
}

/// A finding can be checked independently, even when a lab's reasoning is unknown.
/// Links tell the reader where to look. They never apply a criterion.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(deny_unknown_fields)]
pub struct Observation {
    pub source: String,
    pub finding: String,
    pub reason: String,
    pub origin: Origin,
    pub verified: bool,
    pub codes: std::collections::BTreeSet<String>,
    pub report: Option<usize>,
}

impl Observation {
    fn check(&self, reports: usize) -> Result<(), CaseError> {
        if self.report.is_some_and(|i| i >= reports) {
            return Err(CaseError::BadReview("Observation refers to a missing report".into()));
        }
        if self.codes.len() > MAX_REVIEW_ENTRIES
            || self.codes.iter().any(|code| code.trim().is_empty() || code.chars().count() > MAX_REVIEW_NAME_CHARS)
        {
            return Err(CaseError::BadReview("Invalid observation criteria".into()));
        }
        if [&self.source, &self.finding, &self.reason].iter().any(|s| s.chars().count() > MAX_OBSERVATION_CHARS) {
            return Err(CaseError::BadReview(format!("Observation fields allow {MAX_OBSERVATION_CHARS} characters")));
        }
        Ok(())
    }
}

/// Saved review answers, including entries from rules no longer in use.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(deny_unknown_fields)]
pub struct CaseReview {
    #[serde(default)]
    pub decisions: BTreeMap<String, ReviewDecision>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<Vec<Observation>>"))]
    pub observations: Vec<Observation>,
    #[serde(default)]
    pub facts: BTreeMap<String, String>,
    /// The prediction tool the curator chose for this case, before seeing any score: an id
    /// of `[[predictors]]`. It decides which score is read as evidence and applies nothing.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub prediction_tool: Option<String>,
}

impl CaseReview {
    pub fn is_empty(&self) -> bool {
        self.decisions.is_empty()
            && self.facts.is_empty()
            && self.observations.is_empty()
            && self.prediction_tool.is_none()
    }

    /// Names of entries these rules cannot read: decisions about criteria they lack,
    /// facts they do not ask or answers they do not list, and a prediction tool without limits. The entries stay saved
    /// for the rules that made them, are shown as set aside, and never count as progress.
    pub fn set_aside(&self, rules: &RuleSet) -> Vec<&str> {
        let decisions = self.decisions.keys().filter(|code| rules.criterion(code).is_none());
        let facts = self
            .facts
            .iter()
            .filter(|(id, answer)| !rules.fact(id).is_some_and(|fact| fact.lists(answer)))
            .map(|(id, _)| id);
        let tool = self.prediction_tool.iter().filter(|id| rules.predictor(id).is_none());
        decisions.chain(facts).chain(tool).map(String::as_str).collect()
    }

    pub(super) fn check(&self, today: &[Applied], reports: usize) -> Result<(), CaseError> {
        if self.observations.len() > MAX_OBSERVATIONS {
            return Err(CaseError::BadReview(format!("At most {MAX_OBSERVATIONS} observations are allowed")));
        }
        for item in &self.observations {
            item.check(reports)?;
        }
        if self.decisions.len() > MAX_REVIEW_ENTRIES || self.facts.len() > MAX_REVIEW_ENTRIES {
            return Err(CaseError::BadReview(format!(
                "at most {MAX_REVIEW_ENTRIES} decisions and {MAX_REVIEW_ENTRIES} facts are allowed"
            )));
        }
        for key in self.decisions.keys().chain(self.facts.keys()).chain(&self.prediction_tool) {
            if key.trim().is_empty() || key.chars().count() > MAX_REVIEW_NAME_CHARS {
                return Err(CaseError::BadReview(format!(
                    "names must contain 1 to {MAX_REVIEW_NAME_CHARS} characters"
                )));
            }
        }
        for answer in self.facts.values() {
            if answer.trim().is_empty() || answer.chars().count() > MAX_REVIEW_ANSWER_CHARS {
                return Err(CaseError::BadReview(format!(
                    "fact answers must contain 1 to {MAX_REVIEW_ANSWER_CHARS} characters"
                )));
            }
        }
        for item in today {
            if self.decisions.contains_key(&item.code) {
                return Err(CaseError::BadReview(format!("{} is both counted and excluded or deferred", item.code)));
            }
        }
        Ok(())
    }
}
