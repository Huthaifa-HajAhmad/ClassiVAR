//! The card that names the next open question. `CaseReview::next_step` chooses it.

use classivar_core::case::step_name;

use super::focus::tagged;
use super::*;

impl Workbench {
    /// The suggested step as one button with its reason, after the current decisions.
    /// Absent when no step is left open.
    pub(in crate::view::panels) fn next_step_card(&self, open: usize, cx: &mut Context<Self>) -> Option<Div> {
        let today = to_applied(&self.today);
        let next = self.review.next_step(self.rules, &today, Some(open))?;
        let (target, name, reason) = (next.index, step_name(&next.step.id), next.reason.text(self.rules));
        let button = crate::look::secondary_button("guided-next-step", format!("Go to {name}"), cx)
            .accessibility_label(format!("Go to step {}, {name}: {reason}", target + 1))
            .small()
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
                .child(crate::look::caption(cx).child(reason)),
        )
    }
}
