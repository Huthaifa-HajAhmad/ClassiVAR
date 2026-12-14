//! The step to open next, chosen from the curator's own fact answers, the hints those
//! answers match, the deferred criteria and the progress so far. It only names a step
//! to open. It never answers a criterion, applies evidence or says the review is done.

use classivar_core::case::{CaseReview, Progress, ReviewState};
use classivar_core::rules::ReviewStep;
use classivar_core::{Applied, RuleSet};

use super::facts::hint_note;
use super::focus::tagged;
use super::page::{progress_words, step_name};
use super::*;
use crate::view::guided::join_codes;

/// A step to open, its name, and a short reason in words.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(in crate::view::panels) struct NextStep {
    pub index: usize,
    pub name: String,
    pub reason: String,
}

/// The step to open after `open`: a matching hint first, then deferred criteria, then
/// the next step with criteria not yet reviewed. Steps are checked in path order,
/// starting after `open` and wrapping around. `None` when nothing is left open.
pub(in crate::view::panels) fn next_step(
    rules: &RuleSet,
    review: &CaseReview,
    today: &[Applied],
    open: usize,
) -> Option<NextStep> {
    let path = rules.path.as_deref()?;
    let order = (open + 1..path.len()).chain(0..open.min(path.len()));
    // A step is open while a criterion is unreviewed or deferred.
    let open_steps: Vec<(usize, &ReviewStep, Progress)> = order
        .map(|i| (i, &path[i], review.progress(rules, today, &path[i].criteria)))
        .filter(|(_, _, progress)| progress.reviewed < progress.total || progress.deferred > 0)
        .collect();
    let hinted = open_steps.iter().find_map(|(i, step, _)| {
        let hint = step.matching_hints(&review.facts).into_iter().next()?;
        Some(NextStep { index: *i, name: step_name(&step.id), reason: hint_note(rules, hint) })
    });
    let deferred = open_steps.iter().find(|(_, _, progress)| progress.deferred > 0).map(|(i, step, _)| {
        let codes: Vec<&str> = step
            .criteria
            .iter()
            .map(String::as_str)
            .filter(|code| review.state(rules, today, code) == ReviewState::Deferred)
            .collect();
        NextStep { index: *i, name: step_name(&step.id), reason: format!("Deferred: {}", join_codes(&codes)) }
    });
    let unreviewed =
        open_steps.iter().find(|(_, _, progress)| progress.reviewed < progress.total).map(|(i, step, progress)| {
            NextStep { index: *i, name: step_name(&step.id), reason: progress_words(*progress) }
        });
    hinted.or(deferred).or(unreviewed)
}

impl Workbench {
    /// The suggested step as one button with its reason, after the current decisions.
    /// Absent when no step is left open.
    pub(in crate::view::panels) fn next_step_card(&self, open: usize, cx: &mut Context<Self>) -> Option<Div> {
        let today = to_applied(&self.today);
        let next = next_step(self.rules, &self.review, &today, open)?;
        let target = next.index;
        let muted = cx.theme().muted_foreground;
        let button = Button::new("guided-next-step")
            .label(format!("Go to {}", next.name))
            .accessibility_label(format!("Go to step {}, {}: {}", target + 1, next.name, next.reason))
            .small()
            .outline()
            .on_click(cx.listener(move |this, _, _, cx| {
                this.go_to_step(target);
                cx.notify();
            }));
        Some(
            div()
                .debug_selector(|| "guided-next-card".to_string())
                .flex()
                .flex_wrap()
                .items_center()
                .gap_2()
                .child(tagged("guided-next-step".into(), button))
                .child(caption(muted).whitespace_normal().child(next.reason)),
        )
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::RuleSet;
    use classivar_core::case::{CaseReview, ReviewDecision};

    use super::super::page::step_name;
    use super::{NextStep, next_step};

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
}
