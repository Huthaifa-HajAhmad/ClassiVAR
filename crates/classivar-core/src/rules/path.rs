//! Optional review order. Steps guide navigation, never select evidence.

use super::{Hint, ReviewItem, RuleError, RuleSet};
use serde::Deserialize;
use std::collections::HashSet;

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReviewStep {
    pub id: String,
    pub question: String,
    pub criteria: Vec<String>,
    pub helper: Option<String>,
    #[serde(default)]
    pub hints: Vec<Hint>,
}

/// Criteria owned by each evidence helper. References do not apply evidence.
pub const HELPER_CRITERIA: &[(&str, &[&str])] = &[
    ("population", &["BA1", "BS1", "PM2"]),
    ("predictor", &["PP3", "BP4"]),
    ("functional", &["PS3", "BS3"]),
    ("locus", &["PP1", "PP4"]),
    ("segregation", &["BS4"]),
    ("de-novo", &["PS2", "PM6"]),
    ("pm3", &["PM3"]),
];

/// The criteria owned by one evidence helper, from the shared table.
pub fn helper_criteria(key: &str) -> Option<&'static [&'static str]> {
    HELPER_CRITERIA.iter().find(|(helper, _)| *helper == key).map(|(_, codes)| *codes)
}

impl RuleSet {
    pub(super) fn check_path(&self, known: &HashSet<&str>) -> Result<(), RuleError> {
        self.check_facts()?;
        let Some(path) = &self.path else { return Ok(()) };
        let mut ids = HashSet::new();
        let mut codes = HashSet::new();
        for step in path {
            if step.id.trim().is_empty()
                || !ids.insert(&step.id)
                || step.question.trim().is_empty()
                || step.criteria.is_empty()
            {
                return Err(RuleError::BadPath("steps need unique nonempty ids, questions and criteria".into()));
            }
            for code in &step.criteria {
                if self.criterion(code).is_none() || !codes.insert(code.as_str()) {
                    return Err(RuleError::BadPath(format!("unknown or repeated criterion {code}")));
                }
            }
            check_helper(step)?;
            self.check_hints(step, known)?;
        }
        if codes.len() != self.criteria.len() {
            return Err(RuleError::BadPath("the path must cover every criterion once".into()));
        }
        Ok(())
    }
}

impl RuleSet {
    /// The sign-off entries of the guided review: facts, steps and hints.
    pub(super) fn guided_items(&self) -> Vec<ReviewItem> {
        let facts = self.facts.iter().map(|fact| ReviewItem {
            id: format!("fact:{}", fact.id),
            summary: format!("{} ({})", fact.question, fact.answers.join(" / ")),
        });
        let steps = self.path.iter().flatten().flat_map(|step| {
            let question = ReviewItem { id: format!("path:{}", step.id), summary: step.question.clone() };
            std::iter::once(question).chain(step.hints.iter().map(|hint| ReviewItem {
                id: format!("hint:{}:{}={}", step.id, hint.fact, hint.answer),
                summary: hint.text.clone(),
            }))
        });
        facts.chain(steps).collect()
    }
}

/// A helper fills all its criteria at once, so they must all be on its step.
fn check_helper(step: &ReviewStep) -> Result<(), RuleError> {
    let Some(helper) = &step.helper else { return Ok(()) };
    let owned = HELPER_CRITERIA.iter().find(|(key, _)| key == helper);
    if owned.is_some_and(|(_, owned)| owned.iter().all(|c| step.criteria.iter().any(|s| s == c))) {
        return Ok(());
    }
    Err(RuleError::BadPath(format!(
        "{} names an unknown helper, or one whose criteria are not all on this step",
        step.id
    )))
}

impl RuleSet {
    /// Every criterion of `applied` that cannot be used with `code`, in rule order. A helper
    /// reading for `code` then offers to replace all of them instead of a plain Apply.
    pub fn rivals(&self, applied: impl Fn(&str) -> bool, code: &str) -> Vec<&str> {
        let mut found = Vec::new();
        for pair in &self.exclusive_pairs {
            let other = match code {
                _ if pair.a == code => pair.b.as_str(),
                _ if pair.b == code => pair.a.as_str(),
                _ => continue,
            };
            if applied(other) && !found.contains(&other) {
                found.push(other);
            }
        }
        found
    }
}
