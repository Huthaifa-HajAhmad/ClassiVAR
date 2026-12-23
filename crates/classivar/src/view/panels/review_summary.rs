//! Review progress, deferred questions and the final decision summary.

pub(super) mod impact;
mod section;

use super::focus::{Page, tagged};
use super::*;
use classivar_core::case::ReviewState;

impl Workbench {
    pub(super) fn review_actions(&self, summary_button: bool, cx: &mut Context<Self>) -> Div {
        let progress = self.review.total_progress(self.rules, &to_applied(&self.today));
        let next = self.rules.path.as_ref().and_then(|path| {
            path.iter()
                .position(|step| step.criteria.iter().any(|code| self.review_state(code) == ReviewState::Deferred))
        });
        let deferred = crate::look::quiet_button("review-deferred", format!("Review deferred · {}", progress.deferred))
            .small()
            .disabled(next.is_none())
            .on_click(cx.listener(move |this, _, _, cx| {
                if let Some(index) = next {
                    this.go_to_step(index);
                }
                cx.notify();
            }));
        let summary = crate::look::quiet_button("review-summary-open", "Review summary").small().on_click(cx.listener(
            |this, _, _, cx| {
                this.close_pages();
                this.review_layout.summary = true;
                cx.notify();
            },
        ));
        div()
            .flex()
            .flex_wrap()
            .gap_2()
            .child(tagged("review-deferred".into(), deferred))
            .when(summary_button, |row| row.child(tagged("review-summary-open".into(), summary)))
    }

    pub(super) fn review_progress(&self, summary_button: bool, cx: &mut Context<Self>) -> Div {
        let progress = self.review.total_progress(self.rules, &to_applied(&self.today));
        let counted = self.score_on_screen().map(|score| score.items.iter().filter(|item| item.counted).count());
        let fraction = if progress.total == 0 { 0. } else { progress.reviewed as f32 / progress.total as f32 };
        div()
            .debug_selector(|| "review-strip".into())
            .flex()
            .flex_col()
            .gap_2()
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_3()
                    .child(crate::look::caption(cx).child(classivar_core::case::progress_words(progress)))
                    .when_some(counted.ok(), |row, n| row.child(crate::look::caption(cx).child(format!("{n} counted"))))
                    .child(div().flex_1())
                    .child(self.review_actions(summary_button, cx)),
            )
            .child(
                div()
                    .h(px(5.))
                    .w_full()
                    .rounded_full()
                    .bg(cx.theme().muted)
                    .child(div().h_full().w(relative(fraction)).rounded_full().bg(cx.theme().foreground)),
            )
    }

    pub(super) fn review_summary_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        let result = self.score_on_screen();
        let condition =
            self.variant.condition.as_ref().map(|c| c.name.clone()).unwrap_or_else(|| "Condition not chosen".into());
        let mut body = div()
            .flex()
            .flex_col()
            .gap_6()
            .child(crate::look::body().child(condition))
            .child(self.review_progress(false, cx));
        if let Ok(result) = result {
            body = self.result_notes(&result, body, cx);
        }
        body = body.child(self.interpretation_summary(cx));
        body = body.child(self.decision_impact(cx));
        let states = self.rules.criteria.iter().map(|c| (c.code.as_str(), self.review_state(&c.code)));
        for (state, codes) in summary_groups(states) {
            body = body.child(self.summary_group(state, &codes, cx));
        }
        let set_aside = self.review.set_aside(self.rules);
        if !set_aside.is_empty() {
            body = body.child(
                crate::look::body().child(format!("Saved entries outside these rules · {}", set_aside.join(", "))),
            );
        }
        let back = self.back_button(
            ("review-summary-back".into(), "review-summary-back".into()),
            "Back to the review questions".into(),
            |this| this.review_layout.summary = false,
            cx,
        );
        self.focus_page(
            width,
            Page {
                id: "review-summary".into(),
                back,
                kicker: "Today's evidence".into(),
                title: crate::look::title().child("Review your decisions").into_any_element(),
                intro: None,
                body,
                footer: None,
            },
            cx,
        )
    }

    /// The class with its status and notes, then a notice for each conflict between criteria.
    fn result_notes(&self, result: &Assessment, body: Div, cx: &mut Context<Self>) -> Div {
        let label = result.class().map_or_else(
            || if result.has_evidence { "Class withheld".into() } else { "No class yet".into() },
            |class| format!("{} · {} points", class.label(), result.total_points),
        );
        body.child(crate::look::title().child(label))
            .child(super::picture::status_pill(self.rules, cx))
            .children(self.notes(result, self.variant_name(cx).as_deref(), cx))
            .children(result.conflicts.iter().map(|conflict| {
                notice(
                    format!("{} and {} cannot both apply. {}", conflict.a, conflict.b, conflict.reason),
                    warning_fill(),
                    warning_ink(),
                )
            }))
    }

    /// One group of the summary. Counted and deferred criteria get a row each, with the
    /// strength and reason; the rest are small code buttons that open the criterion.
    fn summary_group(&self, state: ReviewState, codes: &[&str], cx: &mut Context<Self>) -> Div {
        let title = format!("{} · {}", crate::view::guided::state_words(state), codes.len());
        let head = div()
            .flex()
            .items_center()
            .gap_2()
            .child(super::guided::row::state_cell(state, None, 10., cx))
            .child(crate::look::heading().child(title));
        let criteria: Vec<&'static Criterion> = codes.iter().filter_map(|code| self.rules.criterion(code)).collect();
        let group = div().debug_selector(move || format!("summary-{state:?}")).flex().flex_col().gap_2().child(head);
        if matches!(state, ReviewState::Applied | ReviewState::Deferred) {
            let rows: Vec<Div> = criteria.into_iter().map(|c| self.summary_criterion(c, cx)).collect();
            return group.children(rows);
        }
        let chips: Vec<_> = criteria.into_iter().map(|c| self.summary_code(c, cx)).collect();
        group.child(div().flex().flex_wrap().gap_2().children(chips))
    }

    /// A criterion left for later, as one small button that opens its page.
    fn summary_code(&self, criterion: &'static Criterion, cx: &mut Context<Self>) -> Button {
        let code = criterion.code.clone();
        crate::look::secondary_button(format!("summary-code-{code}"), code.clone(), cx)
            .accessibility_label(format!("Review {code}: {}", criterion.title))
            .tooltip(criterion.title.clone())
            .small()
            .on_click(cx.listener(move |this, _, _, cx| {
                this.review_layout.summary = false;
                this.about = Some(code.clone());
                cx.notify();
            }))
    }

    fn summary_criterion(&self, criterion: &'static Criterion, cx: &mut Context<Self>) -> Div {
        let code = criterion.code.clone();
        let state = crate::view::guided::state_words(self.review_state(&code));
        let choice = self.today.get(&code);
        let details = choice.map_or(state.to_string(), |choice| {
            let points = self.signed_points(criterion, choice.strength);
            let unit = if points.abs() == 1 { "point" } else { "points" };
            format!("{state} · {} · {} {unit}", choice.strength.label(), super::point_axis::signed(points))
        });
        let button = crate::look::quiet_button(format!("summary-review-{code}"), "Review")
            .accessibility_label(format!("Review {code}"))
            .small()
            .on_click(cx.listener(move |this, _, _, cx| {
                this.review_layout.summary = false;
                this.about = Some(code.clone());
                cx.notify();
            }));
        div()
            .flex()
            .flex_col()
            .gap_2()
            .py_3()
            .border_t_1()
            .border_color(cx.theme().border)
            .child(
                div()
                    .flex()
                    .items_start()
                    .gap_3()
                    .child(crate::look::figure(14., cx).w(px(55.)).child(criterion.code.clone()))
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .child(criterion.title.clone())
                            .child(crate::look::caption(cx).child(details)),
                    )
                    .child(button),
            )
            .children(choice.and_then(|choice| choice.reason.clone()).map(|reason| crate::look::body().child(reason)))
    }
}

/// The summary's groups in reading order: counted, deferred, not yet reviewed, does not
/// apply. Reference-only criteria are left out, and so is any empty group.
fn summary_groups<'a>(states: impl IntoIterator<Item = (&'a str, ReviewState)>) -> Vec<(ReviewState, Vec<&'a str>)> {
    let order = [ReviewState::Applied, ReviewState::Deferred, ReviewState::NotYetReviewed, ReviewState::DoesNotApply];
    let states: Vec<_> = states.into_iter().collect();
    order
        .into_iter()
        .map(|wanted| (wanted, states.iter().filter(|(_, state)| *state == wanted).map(|(code, _)| *code).collect()))
        .filter(|(_, codes): &(ReviewState, Vec<&str>)| !codes.is_empty())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::summary_groups;
    use classivar_core::case::ReviewState::*;

    #[test]
    fn counted_and_deferred_come_first_and_reference_only_criteria_are_left_out() {
        let groups = summary_groups([
            ("PVS1", NotYetReviewed),
            ("PS3", Applied),
            ("PP3", Deferred),
            ("BA1", DoesNotApply),
            ("PP5", ReferenceOnly),
            ("PM2", Applied),
        ]);
        let order: Vec<_> = groups.iter().map(|(state, codes)| (*state, codes.clone())).collect();
        assert_eq!(
            order,
            [
                (Applied, vec!["PS3", "PM2"]),
                (Deferred, vec!["PP3"]),
                (NotYetReviewed, vec!["PVS1"]),
                (DoesNotApply, vec!["BA1"]),
            ]
        );
    }

    #[test]
    fn an_empty_group_is_not_listed() {
        let groups = summary_groups([("PS3", Applied)]);
        assert_eq!(groups.len(), 1);
    }
}
