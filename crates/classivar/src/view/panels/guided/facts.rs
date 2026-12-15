//! Optional variant-context fact questions and the sourced hints their answers add
//! to guided review steps. Facts and hints are words only: they never apply, exclude
//! or score criteria, and every step stays open.

use std::collections::BTreeMap;

use classivar_core::rules::{Fact, Hint, ReviewStep, RuleSet};

use super::focus::tagged;
use super::page::step_name;
use super::*;

/// Capitalize a fact answer for display without altering clinical symbols:
/// "in-frame indel" -> "In-frame indel", "canonical splice (±1,2)" -> "Canonical splice (±1,2)".
pub(in crate::view::panels) fn answer_label(answer: &str) -> String {
    let mut chars = answer.chars();
    chars.next().map(|first| first.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

/// One-line summary of answered facts, or a short prompt when none are answered yet.
pub(in crate::view::panels) fn facts_summary(facts: &[Fact], answers: &BTreeMap<String, String>) -> String {
    let parts: Vec<String> = facts
        .iter()
        .filter_map(|fact| {
            let chosen = answers.get(&fact.id).filter(|a| fact.lists(a))?;
            Some(format!("{}: {}", step_name(&fact.id), answer_label(chosen)))
        })
        .collect();
    if parts.is_empty() {
        "Optional: answers add sourced hints and never score evidence.".to_string()
    } else {
        parts.join(" · ")
    }
}

impl Workbench {
    /// What the curator kept on the Evidence page for this question's criteria, so the
    /// question is answered next to its evidence. Kept evidence is not a decision: each
    /// entry names the criteria it bears on, and only Apply counts anything.
    pub(in crate::view::panels) fn guided_observations(
        &self,
        step: &ReviewStep,
        cx: &mut Context<Self>,
    ) -> Option<Div> {
        let items: Vec<_> = (self.review.observations.iter())
            .filter(|item| item.codes.iter().any(|code| step.criteria.contains(code)))
            .collect();
        if items.is_empty() {
            return None;
        }
        let mut list = div()
            .debug_selector(|| "guided-observations".into())
            .flex()
            .flex_col()
            .gap_2()
            .child(crate::look::eyebrow(format!("Kept on Evidence · {}", items.len()), cx));
        for item in items {
            let codes = item.codes.iter().cloned().collect::<Vec<_>>().join(", ");
            list = list.child(
                self.finding_details(item, cx).child(crate::look::caption(cx).child(format!("Bears on {codes}"))),
            );
        }
        Some(list)
    }

    /// The collapsible optional variant-context card above the open step.
    pub(in crate::view::panels) fn guided_facts_card(&self, cx: &mut Context<Self>) -> Option<Div> {
        if self.rules.facts.is_empty() {
            return None;
        }
        let summary = facts_summary(&self.rules.facts, &self.review.facts);
        let any = self.rules.facts.iter().any(|f| self.review.facts.get(&f.id).is_some_and(|a| f.lists(a)));
        let label = match (self.facts_open, any) {
            (true, _) => "Hide",
            (false, true) => "Edit",
            (false, false) => "Answer",
        };
        let toggle = crate::look::quiet_button("guided-facts-toggle", label)
            .accessibility_label(if self.facts_open {
                "Hide optional variant context questions"
            } else {
                "Answer optional variant context questions"
            })
            .small()
            .on_click(cx.listener(|this, _, _, cx| {
                this.facts_open = !this.facts_open;
                cx.notify();
            }));
        let head = div()
            .flex()
            .items_center()
            .gap_2()
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .flex()
                    .flex_col()
                    .gap_1()
                    .child(crate::look::eyebrow("Variant type and splicing", cx))
                    .when(any, |d| d.child(crate::look::caption(cx).child(summary))),
            )
            .child(tagged("guided-facts-toggle".into(), toggle));
        let mut card = crate::look::card(cx).flex().flex_col().gap_3().child(head);
        if self.facts_open {
            card =
                card.child(crate::look::caption(cx).child(
                    "Optional. Answers add hints to the steps below; they never apply, exclude or score criteria.",
                ));
            for fact in &self.rules.facts {
                card = card.child(self.fact_question(fact, cx));
            }
        }
        Some(card)
    }

    fn fact_question(&self, fact: &'static Fact, cx: &mut Context<Self>) -> Div {
        let chosen = self.review.facts.get(&fact.id).map(String::as_str);
        let mut chips = div().flex().flex_wrap().gap_2();
        for (i, answer) in fact.answers.iter().enumerate() {
            let active = chosen == Some(answer.as_str());
            let id = format!("guided-fact-{}-{i}", fact.id);
            let fact_id = fact.id.clone();
            let value = answer.clone();
            let label = answer_label(answer);
            let button = crate::look::segment(id.clone(), label.clone(), active, cx)
                .border_1()
                .border_color(if active { crate::look::edge(cx) } else { cx.theme().border })
                .accessibility_label(format!("{}: {label}", fact.question))
                .on_click(cx.listener(move |this, _, _, cx| {
                    let next = (!active).then(|| value.clone());
                    this.set_fact(&fact_id, next);
                    cx.notify();
                }));
            chips = chips.child(tagged(id, button));
        }
        div()
            .flex()
            .flex_col()
            .gap_1()
            .child(crate::look::body().font_weight(FontWeight::SEMIBOLD).child(fact.question.clone()))
            .child(chips)
    }

    /// Matching hints for the open step, shown under the step's question.
    pub(in crate::view::panels) fn step_hints(&self, step: &'static ReviewStep, cx: &App) -> Option<Div> {
        let hints = step.matching_hints(&self.review.facts);
        if hints.is_empty() {
            return None;
        }
        let selector = format!("guided-hints-{}", step.id);
        let items = hints.into_iter().map(|hint| self.hint_item(hint, cx));
        Some(
            crate::look::card(cx)
                .debug_selector(move || selector)
                .border_1()
                .border_color(cx.theme().border)
                .flex()
                .flex_col()
                .gap_2()
                .child(crate::look::eyebrow("Hints · guidance only (does not score)", cx))
                .children(items),
        )
    }

    fn hint_item(&self, hint: &Hint, cx: &App) -> Div {
        div()
            .flex()
            .flex_col()
            .gap_1()
            .child(crate::look::body().child(hint.text.clone()))
            .child(crate::look::caption(cx).child(hint_note(self.rules, hint)))
    }
}

/// A hint's short label: its fact and answer, then the first author of its source,
/// such as "Consequence: Missense · Richards S, et al".
pub(in crate::view::panels) fn hint_note(rules: &RuleSet, hint: &Hint) -> String {
    let source = rules
        .source(&hint.source)
        .map(|s| s.citation.split('.').next().unwrap_or(&s.citation).trim())
        .unwrap_or(&hint.source);
    format!("{}: {} · {}", step_name(&hint.fact), answer_label(&hint.answer), source)
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use classivar_core::RuleSet;

    use super::{answer_label, facts_summary};

    #[test]
    fn answer_labels_and_summary_read_cleanly_and_ignore_unlisted_answers() {
        assert_eq!(answer_label("in-frame indel"), "In-frame indel");
        assert_eq!(answer_label("unknown"), "Unknown");
        let rules = RuleSet::builtin().unwrap();
        let mut answers = BTreeMap::new();
        assert!(facts_summary(&rules.facts, &answers).contains("never score evidence"));
        answers.insert("consequence".into(), "missense".into());
        answers.insert("splicing".into(), "unlisted answer".into());
        assert_eq!(facts_summary(&rules.facts, &answers), "Consequence: Missense");
        answers.insert("splicing".into(), "predicted splicing impact".into());
        assert_eq!(
            facts_summary(&rules.facts, &answers),
            "Consequence: Missense · Splicing: Predicted splicing impact"
        );
    }
}
