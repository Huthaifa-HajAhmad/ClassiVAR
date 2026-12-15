//! The guided review in the editor sheet: the list of steps with their progress, then
//! the open step: its question, the helpers for its criteria, one row per criterion,
//! and Previous and Next. It edits the same evidence as the free list.

use classivar_core::Progress;
use classivar_core::rules::ReviewStep;

use super::focus::tagged;
use super::*;

impl Workbench {
    /// The steps, the optional context questions, and the open step, for the sheet's scrolling list.
    pub(in crate::view::panels) fn guided_body(
        &self,
        path: &'static [ReviewStep],
        index: usize,
        cx: &mut Context<Self>,
    ) -> Div {
        let step = &path[index.min(path.len() - 1)];
        div().flex().flex_col().gap_2().child(self.guided_steps(path, index, cx)).child(self.guided_step(
            step,
            index,
            path.len(),
            cx,
        ))
    }

    /// The current step is named. Every step has its name and progress in the tooltip and accessible label.
    fn guided_steps(&self, path: &'static [ReviewStep], open: usize, cx: &mut Context<Self>) -> Div {
        let mut list = div().flex().flex_wrap().items_center().gap_1();
        for (i, step) in path.iter().enumerate() {
            list = list.child(self.guided_step_button(step, i, i == open, cx));
        }
        list
    }

    fn guided_step_button(&self, step: &ReviewStep, i: usize, open: bool, cx: &mut Context<Self>) -> Div {
        let progress = self.review.progress(self.rules, &to_applied(&self.today), &step.criteria);
        let hint = progress_words(progress);
        let name = step_name(&step.id);
        let label = question_label(&name, progress);
        let fill = if progress.deferred > 0 { warning_fill().into() } else { cx.theme().foreground };
        // How much of the question is reviewed, drawn as a bar that fills up.
        let share = if progress.total == 0 { 0. } else { progress.reviewed as f32 / progress.total as f32 };
        let bar = div().w_full().h(px(3.)).rounded_full().bg(cx.theme().border).child(
            div().h_full().w(relative(share.max(if progress.deferred > 0 { 1. } else { 0. }))).rounded_full().bg(fill),
        );
        let button = crate::look::tab(format!("guided-step-{}", step.id), open, cx)
            .accessibility_label(format!("Question {}, {name}: {hint}", i + 1))
            .tooltip(format!("{name} · {hint}"))
            .child(div().flex().flex_col().gap_1().items_center().child(label).child(bar))
            .on_click(cx.listener(move |this, _, _, cx| {
                this.go_to_step(i);
                cx.notify();
            }));
        let selector = format!("guided-step-{}", step.id);
        div().debug_selector(move || selector).child(button)
    }

    /// The open step: its question, its helpers, its criteria, and Previous and Next.
    fn guided_step(&self, step: &'static ReviewStep, index: usize, steps: usize, cx: &mut Context<Self>) -> Div {
        let border = cx.theme().border;
        let mut rows = div().flex().flex_col().gap_2();
        for c in step.criteria.iter().filter_map(|code| self.rules.criterion(code)) {
            rows = rows.child(self.guided_row(c, cx));
        }
        div()
            .debug_selector(|| "guided-step-page".to_string())
            .flex()
            .flex_col()
            .gap_3()
            .pt_3()
            .border_t_1()
            .border_color(border)
            .child(self.step_heading(step, index, steps, cx))
            .child(crate::look::title().debug_selector(|| "guided-question".into()).child(step.question.clone()))
            .children(self.concept_panel(step, cx))
            .children(self.guided_facts_card(cx))
            .children(self.step_hints(step, cx))
            .children(self.guided_observations(step, cx))
            .children(self.helper_cards_for(&step.criteria, cx))
            .child(rows)
            .children(self.next_step_card(index, cx))
    }

    fn step_heading(&self, step: &ReviewStep, index: usize, steps: usize, cx: &mut Context<Self>) -> Div {
        div()
            .flex()
            .items_center()
            .flex_wrap()
            .gap_2()
            .child(crate::look::eyebrow(format!("Question {} of {steps} · {}", index + 1, step_name(&step.id)), cx))
            .child(div().flex_1())
            .when(
                matches!(step.id.as_str(), "population" | "predictors") && self.checked_substitution(cx).is_some(),
                |row| row.child(self.find_evidence_button(cx)),
            )
            .children(self.concept_button(step, cx))
    }

    /// Opens the Evidence step from a question that public data answers.
    fn find_evidence_button(&self, cx: &mut Context<Self>) -> Div {
        let button = crate::look::secondary_button("find-evidence", "Find public evidence", cx).small();
        tagged(
            "find-evidence".into(),
            button.on_click(cx.listener(|this, _, _, cx| {
                this.investigate();
                cx.notify();
            })),
        )
    }

    pub(in crate::view::panels) fn guided_nav(&self, index: usize, steps: usize, cx: &mut Context<Self>) -> Div {
        let previous = crate::look::quiet_button("guided-previous", "Previous")
            .icon(Icon::new(IconName::ChevronLeft))
            .accessibility_label("Previous question")
            .track_focus(&self.handles.step_previous)
            .small()
            .disabled(index == 0)
            .on_click(cx.listener(move |this, _, _, cx| {
                this.go_to_step(index.saturating_sub(1));
                cx.notify();
            }));
        let label = (self.rules.path.as_ref().and_then(|path| path.get(index + 1)))
            .map_or_else(|| "Review summary".to_string(), |step| format!("Next · {}", step_name(&step.id)));
        // The name read aloud is the one on screen, so it says where the button goes.
        let next = crate::look::primary_button("guided-next", label.clone())
            .icon(Icon::new(IconName::ChevronRight))
            .accessibility_label(label)
            .track_focus(&self.handles.step_next)
            .small()
            .on_click(cx.listener(move |this, _, _, cx| {
                if index + 1 == steps {
                    this.close_pages();
                    this.review_layout.summary = true;
                } else {
                    this.go_to_step(index + 1);
                }
                cx.notify();
            }));
        let (previous, next) = (tagged("guided-previous".into(), previous), tagged("guided-next".into(), next));
        div()
            .flex_none()
            .flex()
            .flex_wrap()
            .gap_2()
            .px_6()
            .py_3()
            .border_t_1()
            .border_color(cx.theme().border)
            .child(self.primer_button(cx))
            .child(div().flex_1())
            .child(previous)
            .child(next)
    }
}

/// A step's name from its id: "variant-type" reads "Variant type".
pub(in crate::view::panels) fn step_name(id: &str) -> String {
    let words = id.replace('-', " ");
    let mut chars = words.chars();
    chars.next().map(|first| first.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

/// A guided question's chip: its name, with a tick once every criterion in it is
/// reviewed and none is deferred.
fn question_label(name: &str, progress: Progress) -> String {
    let Progress { reviewed, deferred, total } = progress;
    if total > 0 && reviewed == total && deferred == 0 { format!("{name} ✓") } else { name.to_string() }
}

/// "2 of 3 reviewed", with the deferred ones named so that a full count is not read
/// as a finished review; "Reference only" for a step with nothing to review.
pub(in crate::view::panels) fn progress_words(progress: Progress) -> String {
    let Progress { reviewed, deferred, total } = progress;
    match (total, deferred) {
        (0, _) => "Reference only".to_string(),
        (_, 0) => format!("{reviewed} of {total} reviewed"),
        _ => format!("{reviewed} of {total} reviewed, {deferred} deferred"),
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::Progress;

    use super::{progress_words, question_label, step_name};

    #[test]
    fn a_step_is_named_from_its_id_and_counts_what_is_reviewed() {
        assert_eq!(step_name("variant-type"), "Variant type");
        assert_eq!(step_name("de-novo"), "De novo");
        let words = |reviewed, deferred, total| progress_words(Progress { reviewed, deferred, total });
        assert_eq!(words(2, 0, 3), "2 of 3 reviewed");
        assert_eq!(words(3, 1, 3), "3 of 3 reviewed, 1 deferred");
        assert_eq!(words(0, 0, 0), "Reference only");
    }

    #[test]
    fn a_question_is_named_not_numbered_and_marked_when_every_criterion_is_reviewed() {
        let open = Progress { reviewed: 1, deferred: 0, total: 3 };
        assert_eq!(question_label("Population", open), "Population");
        let done = Progress { reviewed: 3, deferred: 0, total: 3 };
        assert_eq!(question_label("Population", done), "Population ✓");
        let deferred = Progress { reviewed: 3, deferred: 1, total: 3 };
        assert_eq!(question_label("Population", deferred), "Population", "a deferred criterion is not finished");
        let reference = Progress { reviewed: 0, deferred: 0, total: 0 };
        assert_eq!(question_label("Other sources", reference), "Other sources");
    }
}
