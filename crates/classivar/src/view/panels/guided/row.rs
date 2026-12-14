//! Review a rule before counting it. A curator can also defer or dismiss it from the list.

use classivar_core::case::{ReviewDecision, ReviewState};

use super::*;
use crate::view::guided::state_words;

impl Workbench {
    /// The review state of `code` today.
    pub(in crate::view) fn review_state(&self, code: &str) -> ReviewState {
        let today = to_applied(&self.today);
        self.review.state(self.rules, &today, code)
    }

    /// One criterion on a step: its row, then its state and the decision buttons.
    pub(in crate::view::panels) fn guided_row(&self, c: &'static Criterion, cx: &mut Context<Self>) -> Div {
        let state = self.review_state(&c.code);
        let muted = cx.theme().muted_foreground;
        let mut actions = div().flex().flex_wrap().items_center().gap_2().px_2();
        if state != ReviewState::NotYetReviewed {
            actions = actions
                .child(state_cell(state, Some(c.direction), 10., cx))
                .child(caption(muted).child(state_words(state)));
        }
        if state != ReviewState::ReferenceOnly {
            actions = actions.child(div().flex_1());
            for (label, decision) in
                [("Does not apply", ReviewDecision::DoesNotApply), ("Defer", ReviewDecision::Deferred)]
            {
                let chosen = self.review.decisions.get(&c.code) == Some(&decision);
                actions = actions.when(!chosen, |row| row.child(self.decision_button(c, label, Some(decision), cx)));
            }
            actions = actions.when(state != ReviewState::NotYetReviewed, |row| {
                row.child(self.decision_button(c, "Clear", None, cx))
            });
        }
        div()
            .flex()
            .flex_col()
            .gap_2()
            .py_2()
            .border_b_1()
            .border_color(cx.theme().border)
            .child(if state == ReviewState::Applied {
                self.criterion_row(c, cx)
            } else {
                self.review_rule(c, cx).into_any_element()
            })
            .child(actions)
    }

    fn review_rule(&self, c: &'static Criterion, cx: &mut Context<Self>) -> Div {
        let label = if c.discouraged { "Read" } else { "Review" };
        let button = Button::new(SharedString::from(format!("review-rule-{}", c.code)))
            .outline()
            .label(label)
            .accessibility_label(format!("{label} {} · {}", c.code, c.title))
            .on_click(cx.listener(move |this, _, _, cx| {
                this.about = Some(c.code.clone());
                cx.notify();
            }));
        let tag = crate::look::figure(16., cx)
            .rounded_md()
            .px_2()
            .py_1()
            .bg(direction_colour(c.direction))
            .text_color(direction_ink())
            .child(c.code.clone());
        div()
            .flex()
            .items_center()
            .gap_3()
            .px_2()
            .child(tag)
            .child(div().flex_1().min_w_0().text_base().whitespace_normal().child(c.title.clone()))
            .child(crate::look::figure(14., cx).child(super::super::primer::direction_words(c.direction)))
            .child(super::focus::tagged(format!("criterion-review-{}", c.code), button))
    }

    fn decision_button(
        &self,
        c: &'static Criterion,
        label: &'static str,
        decision: Option<ReviewDecision>,
        cx: &mut Context<Self>,
    ) -> Div {
        let code = c.code.clone();
        let slug = label.to_lowercase().replace(' ', "-");
        let what = match decision {
            Some(ReviewDecision::DoesNotApply) => format!("Mark {} as does not apply", c.code),
            Some(ReviewDecision::Deferred) => format!("Mark {} as deferred", c.code),
            None => format!("Clear the review of {}: it returns to not yet reviewed", c.code),
        };
        let id = format!("guided-{slug}-{}", c.code);
        let button = Button::new(SharedString::from(id.clone()))
            .label(label)
            .accessibility_label(what)
            .small()
            .ghost()
            .on_click(cx.listener(move |this, _, _, cx| {
                this.decide(&code, decision);
                cx.notify();
            }));
        super::focus::tagged(id, button)
    }
}

/// A small square for one criterion's review state. Applied cells take the
/// direction's colour, or the text colour when no single direction applies (a
/// group that holds criteria for and against disease); the others use theme tokens and the checked warning fill.
/// The state is always also given in words next to it or in an accessible name.
pub(in crate::view::panels) fn state_cell(
    state: ReviewState,
    direction: Option<Direction>,
    size: f32,
    cx: &App,
) -> Div {
    let theme = cx.theme();
    let cell = div().size(px(size)).flex_none().rounded(px(2.)).border_1();
    match state {
        ReviewState::Applied => {
            let fill = direction.map_or(theme.foreground, |d| direction_colour(d).into());
            cell.bg(fill).border_color(fill)
        }
        ReviewState::DoesNotApply => cell.bg(theme.muted_foreground).border_color(theme.muted_foreground),
        ReviewState::Deferred => cell.bg(warning_fill()).border_color(warning_ink()),
        ReviewState::NotYetReviewed => cell.border_color(theme.muted_foreground),
        ReviewState::ReferenceOnly => cell.bg(theme.muted).border_color(theme.border),
    }
}
