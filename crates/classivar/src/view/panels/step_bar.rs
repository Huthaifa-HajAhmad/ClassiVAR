//! The step bar under the top bar: the five steps of the case, each with what it
//! holds so far. The current step is drawn in ink; a done step has a tick. Clicking a
//! step opens its page. The rules for each step's state and line are in `steps.rs`.

use super::*;

impl Workbench {
    /// What the step bar needs, read once per draw from the case on screen.
    pub(super) fn case_facts_for_steps(&self, result: &Assessment, cx: &App) -> CaseFacts {
        let identity = self.variant.identity.as_ref();
        let checked = self.variant_identity_is_current(cx);
        let variant = identity
            .filter(|_| checked)
            .and_then(|identity| identity.mane_select.clone().or_else(|| identity.grch38.clone()))
            .or_else(|| self.variant_name(cx));
        let progress = self.review.total_progress(self.rules, &to_applied(&self.today));
        let class = match result.class() {
            Some(class) => format!("{} · {:+}", class.label(), result.total_points),
            None if result.has_evidence => "Class withheld".into(),
            None => "No class yet".into(),
        };
        CaseFacts {
            variant,
            variant_checked: checked,
            condition: self.variant.condition.as_ref().map(|condition| condition.name.clone()),
            gene: (!self.case_gene.is_empty()).then(|| self.case_gene.clone()),
            gene_link_decided: self.gene_link != classivar_core::GeneDecision::NotDecided,
            observations: self.review.observations.len(),
            reports: self.records.len(),
            reviewed: progress.reviewed,
            deferred: progress.deferred,
            total: progress.total,
            counted: self.today.len(),
            reconstructing: match self.editing {
                Editing::Record(i) => Some((self.records[i].label.clone(), self.records[i].evidence.len())),
                Editing::Today => None,
            },
            class,
        }
    }

    pub(super) fn step_bar(&self, facts: &CaseFacts, cx: &mut Context<Self>) -> Div {
        let compact = self.stage.compact.get();
        let mut bar = crate::look::panel(cx)
            .debug_selector(|| "step-bar".into())
            .mx_4()
            .mb_3()
            .p(px(crate::look::space::XS))
            .flex()
            .items_stretch()
            .gap(px(crate::look::space::XS));
        for step in Step::ALL {
            bar = bar.child(self.step_button(step, facts, compact, cx));
        }
        bar
    }

    fn step_button(&self, step: Step, facts: &CaseFacts, compact: bool, cx: &mut Context<Self>) -> Div {
        let theme = cx.theme();
        let current = self.step == step && !self.welcome;
        let summary = step.summary(facts);
        let (fill, ink, quiet) = if current {
            (theme.primary, theme.primary_foreground, theme.primary_foreground.opacity(0.78))
        } else {
            (theme.transparent, theme.foreground, theme.muted_foreground)
        };
        let style = ButtonCustomVariant::new(cx)
            .color(fill)
            .foreground(ink)
            .hover(if current { fill } else { theme.secondary })
            .active(fill);
        let mark = step_mark(step, current, step.done(facts), ink, cx);
        let words = step_words(step, (!compact).then(|| summary.clone()), quiet);
        let button = Button::new(SharedString::from(format!("step-{}", step.id())))
            .custom(style)
            .w_full()
            .h_auto()
            .px_3()
            .py_2()
            .rounded(px(crate::look::CARD_RADIUS))
            .selected(current)
            .toggled(current)
            .accessibility_label(format!("Step {}: {}. {summary}", step.number(), step.name()))
            .child(div().w_full().flex().items_center().gap_2().child(mark).child(words))
            .on_click(cx.listener(move |this, _, _, cx| {
                this.go_to(step);
                cx.notify();
            }));
        div().debug_selector(move || format!("step-{}", step.id())).flex_1().min_w_0().child(button)
    }
}

/// The round mark before a step's name: its number, or a tick when the step is done.
fn step_mark(step: Step, current: bool, done: bool, ink: Hsla, cx: &App) -> Div {
    let theme = cx.theme();
    let edge = if current {
        ink
    } else if done {
        theme.transparent
    } else {
        theme.input
    };
    div()
        .flex_none()
        .size(px(22.))
        .rounded_full()
        .flex()
        .items_center()
        .justify_center()
        .border_1()
        .border_color(edge)
        .when(done && !current, |mark| mark.bg(theme.muted))
        .child(crate::look::figure(11., cx).child(if done { "✓".to_string() } else { step.number().to_string() }))
}

/// The step's name, and under it one line of what the step holds (left out when narrow).
fn step_words(step: Step, summary: Option<String>, quiet: Hsla) -> Div {
    let name = div()
        .text_size(rems(14. / 16.))
        .line_height(rems(18. / 16.))
        .font_weight(FontWeight::SEMIBOLD)
        .child(step.name());
    div().flex_1().min_w_0().flex().flex_col().items_start().child(name).children(summary.map(|summary| {
        div()
            .w_full()
            .text_size(rems(12. / 16.))
            .line_height(rems(1.))
            .text_color(quiet)
            .overflow_hidden()
            .text_ellipsis()
            .whitespace_nowrap()
            .child(summary)
    }))
}
