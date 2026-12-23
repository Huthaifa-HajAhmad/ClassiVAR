//! Which open question to look at next. The order follows the review, never a guess
//! about which answer would change the class.

use super::words::{hint_note, join_codes, progress_words};
use super::{Applied, CaseReview, Progress, ReviewState};
use crate::rules::{Hint, ReviewStep, RuleSet};

/// Why a step is suggested, strongest reason first.
#[derive(Debug, Clone)]
pub enum StepReason<'a> {
    /// A fact answer matches one of the step's hints.
    Hint(&'a Hint),
    /// The curator put these criteria off.
    Deferred(Vec<&'a str>),
    /// This many kept observations bear on the step, and these criteria are not reviewed.
    Observations { count: usize, codes: Vec<&'a str> },
    /// Nothing special: some criteria are not reviewed yet.
    Unreviewed(Progress),
}

/// A step with something left to review.
#[derive(Debug, Clone)]
pub struct OpenStep<'a> {
    pub index: usize,
    pub step: &'a ReviewStep,
    pub reason: StepReason<'a>,
}

impl StepReason<'_> {
    fn rank(&self) -> u8 {
        match self {
            Self::Hint(_) => 0,
            Self::Deferred(_) => 1,
            Self::Observations { .. } => 2,
            Self::Unreviewed(_) => 3,
        }
    }

    /// The reason in words.
    pub fn text(&self, rules: &RuleSet) -> String {
        match self {
            Self::Hint(hint) => hint_note(rules, hint),
            Self::Deferred(codes) => format!("Deferred: {}", join_codes(codes)),
            Self::Observations { count, codes } => {
                let word = if *count == 1 { "observation" } else { "observations" };
                format!("{count} {word} kept for {}", join_codes(codes))
            }
            Self::Unreviewed(progress) => progress_words(*progress),
        }
    }
}

impl CaseReview {
    /// Every step with something left to review: best reason first, then path order.
    pub fn open_steps<'a>(&self, rules: &'a RuleSet, today: &[Applied]) -> Vec<OpenStep<'a>> {
        let path = rules.path.as_deref().unwrap_or(&[]);
        let mut open: Vec<OpenStep> = path
            .iter()
            .enumerate()
            .filter_map(|(index, step)| Some(OpenStep { index, step, reason: self.reason(rules, today, step)? }))
            .collect();
        open.sort_by_key(|step| step.reason.rank());
        open
    }

    /// The step to suggest while step `open` is on the screen: the best reason, and among
    /// equal reasons the first one after `open`, going round to the start of the path.
    pub fn next_step<'a>(&self, rules: &'a RuleSet, today: &[Applied], open: Option<usize>) -> Option<OpenStep<'a>> {
        self.open_steps(rules, today)
            .into_iter()
            .filter(|step| Some(step.index) != open)
            .min_by_key(|step| (step.reason.rank(), open.is_some_and(|open| step.index < open), step.index))
    }

    fn reason<'a>(&self, rules: &'a RuleSet, today: &[Applied], step: &'a ReviewStep) -> Option<StepReason<'a>> {
        let progress = self.progress(rules, today, &step.criteria);
        if progress.reviewed == progress.total && progress.deferred == 0 {
            return None;
        }
        if let Some(hint) = step.matching_hints(&self.facts).into_iter().next() {
            return Some(StepReason::Hint(hint));
        }
        let in_state = |wanted: ReviewState| -> Vec<&'a str> {
            step.criteria.iter().map(String::as_str).filter(|code| self.state(rules, today, code) == wanted).collect()
        };
        if progress.deferred > 0 {
            return Some(StepReason::Deferred(in_state(ReviewState::Deferred)));
        }
        let codes = in_state(ReviewState::NotYetReviewed);
        let count = self.observations.iter().filter(|o| codes.iter().any(|code| o.codes.contains(*code))).count();
        if count > 0 {
            return Some(StepReason::Observations { count, codes });
        }
        Some(StepReason::Unreviewed(progress))
    }
}

#[cfg(test)]
mod tests {
    use super::super::words::step_name;
    use super::super::{Observation, ReviewDecision};
    use super::*;

    /// A suggestion as the screen shows it.
    #[derive(Debug, PartialEq, Eq)]
    struct NextStep {
        index: usize,
        name: String,
        reason: String,
    }

    fn next_step(rules: &RuleSet, review: &CaseReview, today: &[Applied], open: usize) -> Option<NextStep> {
        let next = review.next_step(rules, today, Some(open))?;
        Some(NextStep { index: next.index, name: step_name(&next.step.id), reason: next.reason.text(rules) })
    }

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    /// The path index of a step, by its id.
    fn at(id: &str) -> usize {
        rules().path.iter().flatten().position(|step| step.id == id).expect("the built-in path has this step")
    }

    fn review(decisions: &[(&str, ReviewDecision)], facts: &[(&str, &str)]) -> CaseReview {
        let mut review = CaseReview::default();
        for (code, decision) in decisions {
            review.decisions.insert(code.to_string(), *decision);
        }
        for (id, answer) in facts {
            review.facts.insert(id.to_string(), answer.to_string());
        }
        review
    }

    fn suggest(review: &CaseReview, open: &str) -> Option<NextStep> {
        next_step(rules(), review, &[], at(open))
    }

    fn named(id: &str, reason: &str) -> NextStep {
        NextStep { index: at(id), name: step_name(id), reason: reason.to_string() }
    }

    #[test]
    fn a_fact_answer_with_a_hint_on_an_open_step_comes_before_deferred_and_unreviewed_steps() {
        let review = review(&[("PS3", ReviewDecision::Deferred)], &[("consequence", "missense")]);
        assert_eq!(
            suggest(&review, "population"),
            Some(named("variant-type", "Consequence: Missense · Richards S, et al"))
        );
    }

    #[test]
    fn a_hint_on_a_step_with_nothing_open_is_not_suggested() {
        let variant_type = rules().path.iter().flatten().find(|s| s.id == "variant-type").unwrap();
        let decided: Vec<(&str, ReviewDecision)> =
            variant_type.criteria.iter().map(|code| (code.as_str(), ReviewDecision::DoesNotApply)).collect();
        let review = review(&decided, &[("consequence", "missense")]);
        assert_eq!(
            suggest(&review, "population"),
            Some(named("predictors", "Consequence: Missense · Pejaver V, et al"))
        );
    }

    #[test]
    fn a_deferred_criterion_is_suggested_when_no_answer_points_elsewhere() {
        let review = review(&[("PS3", ReviewDecision::Deferred)], &[]);
        assert_eq!(suggest(&review, "population"), Some(named("functional", "Deferred: PS3")));
    }

    #[test]
    fn without_hints_or_deferrals_the_next_step_with_open_criteria_is_suggested() {
        let unknown = review(&[], &[("consequence", "unknown")]);
        assert_eq!(suggest(&unknown, "variant-type"), Some(named("predictors", "0 of 2 reviewed")));
    }

    #[test]
    fn the_search_wraps_around_to_the_earlier_steps() {
        let last = rules().path.as_ref().map_or(0, Vec::len) - 1;
        let decided: Vec<(&str, ReviewDecision)> = rules()
            .criteria
            .iter()
            .filter(|c| !["BA1", "BS1", "PM2"].contains(&c.code.as_str()))
            .map(|c| (c.code.as_str(), ReviewDecision::DoesNotApply))
            .collect();
        let review = review(&decided, &[]);
        let found = next_step(rules(), &review, &[], last).expect("population is still open");
        assert_eq!(found, named("population", "0 of 3 reviewed"));
    }

    #[test]
    fn the_open_step_is_never_the_suggestion() {
        let review = review(&[("PS3", ReviewDecision::Deferred)], &[]);
        let found = suggest(&review, "functional").expect("other steps are open");
        assert_ne!(found.index, at("functional"));
        assert_eq!(found, named("case-data", "0 of 3 reviewed"));
    }

    #[test]
    fn nothing_is_suggested_when_every_counted_criterion_has_a_decision() {
        let decided: Vec<(&str, ReviewDecision)> =
            rules().criteria.iter().map(|c| (c.code.as_str(), ReviewDecision::DoesNotApply)).collect();
        assert_eq!(suggest(&review(&decided, &[]), "population"), None);
    }

    #[test]
    fn a_kept_observation_comes_after_deferred_steps_and_before_unreviewed_ones() {
        let mut review = review(&[], &[]);
        review.observations.push(Observation { codes: ["PP1".to_string()].into(), ..Observation::default() });
        let found = suggest(&review, "population").expect("steps are open");
        assert_eq!(found.index, at("segregation"));
        assert!(found.reason.starts_with("1 observation kept for PP1"), "{}", found.reason);
        review.decisions.insert("PS3".into(), ReviewDecision::Deferred);
        assert_eq!(suggest(&review, "population"), Some(named("functional", "Deferred: PS3")));
    }

    #[test]
    fn an_observation_for_a_criterion_already_decided_is_not_kept_for_another() {
        let mut review = review(&[("PP1", ReviewDecision::DoesNotApply)], &[]);
        review.observations.push(Observation { codes: ["PP1".to_string()].into(), ..Observation::default() });
        let steps = review.open_steps(rules(), &[]);
        assert!(!steps.iter().any(|step| matches!(step.reason, StepReason::Observations { .. })));
    }
}
