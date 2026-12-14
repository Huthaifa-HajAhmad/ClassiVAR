//! Before the first decision, show where the current work fits in the review.
use super::focus::reading;
use super::*;

impl Workbench {
    pub(super) fn show_guidance(&self) -> bool {
        self.review_first()
            && !self.reading
            && self.today.is_empty()
            && !self.stage.compact.get()
            && !self.review_layout.summary
            && (self.guided.is_some() || self.review_layout.case_open || self.investigation.open)
    }

    pub(super) fn guidance_panel(&self, cx: &mut Context<Self>) -> AnyElement {
        let report = self.mode == Mode::ReportedVariant;
        let (active, instruction) = self.review_instruction(cx);
        let progress = self.review.total_progress(self.rules, &[]);
        let count = self.review.observations.len();
        let steps = [
            ("variant", "Check the variant", self.variant_identity_is_current(cx)),
            ("condition", "Choose a condition", self.variant.condition.is_some()),
            (
                "sources",
                if report { "Investigate reports" } else { "Collect observations" },
                if report { !self.records.is_empty() } else { count > 0 },
            ),
            ("criteria", "Review criteria", progress.reviewed == progress.total && progress.deferred == 0),
        ];
        let mut panel = crate::look::panel(cx)
            .p_5()
            .flex()
            .flex_col()
            .gap_3()
            .child(crate::look::question().child("Review progress"));
        for (i, (id, title, done)) in steps.into_iter().enumerate() {
            panel = panel.child(step_row(i, id, title, done, active == id, cx));
        }
        let deferred = progress.deferred;
        let panel = panel
            .child(reading(instruction))
            .child(
                div()
                    .border_t_1()
                    .border_color(cx.theme().border)
                    .pt_3()
                    .debug_selector(move || format!("guide-observations-{count}"))
                    .child(format!("Observations · {count}")),
            )
            .child(
                div()
                    .debug_selector(move || format!("guide-deferred-{deferred}"))
                    .child(format!("Deferred · {deferred}")),
            )
            .child(crate::look::figure(16., cx).child("Counted criteria · 0"))
            .child(super::picture::status_pill(self.rules, cx))
            .child(Button::new("guide-explanation").small().outline().label("Show explanation").on_click(cx.listener(
                |this, _, _, cx| {
                    this.reading = true;
                    cx.notify();
                },
            )));
        div().id("guidance").flex_1().min_h_0().overflow_y_scroll().child(panel).into_any_element()
    }

    fn source_instruction(&self, cx: &App) -> &'static str {
        if self.investigation.report.is_some() {
            "Compare the lab’s explanation and citations. Keep your own observations separate from the lab’s claims."
        } else if !self.review.observations.is_empty() {
            "Choose Review criteria to weigh the observations you kept. Only criteria you apply can count."
        } else if self.checked_substitution(cx).is_some() {
            "Choose a public source, then Keep observation to save a finding with its source. You can also add one manually."
        } else {
            "Add an observation with its source. You decide later whether it supports a criterion."
        }
    }

    fn review_instruction(&self, cx: &App) -> (&'static str, &'static str) {
        if self.investigation.editor.is_some() {
            return (
                "sources",
                "Check the source and finding, then choose Done. Linking a question leaves its score unchanged.",
            );
        }
        if self.investigation.open {
            return ("sources", self.source_instruction(cx));
        }
        if !self.review_layout.case_open {
            return (
                "criteria",
                "Review opens the rule. Apply adds it to your assessment. Defer leaves the question open.",
            );
        }
        if !self.variant_identity_is_current(cx) {
            return (
                "variant",
                if self.variant_needs_build(cx) {
                    "Choose the genome build used for your coordinate. The same position can mean different variants on different builds."
                } else {
                    "Enter a coordinate or variant ID and choose Check variant. Confirm the match before collecting evidence."
                },
            );
        }
        if self.mode == Mode::ReportedVariant && self.clinvar_variation_id(cx).is_some() && self.records.is_empty() {
            return ("sources", "Import the ClinVar reports, then open a submission to inspect its sources.");
        }
        if self.variant.condition.is_none() {
            return (
                "condition",
                "Choose the condition you are assessing and its inheritance. Check whether the gene is linked to that condition.",
            );
        }
        if self.checked_substitution(cx).is_some() {
            return (
                "sources",
                "Find public evidence to collect observations, or start reviewing criteria with your own sources.",
            );
        }
        ("criteria", "Start reviewing criteria. Use Investigate to record observations from your sources.")
    }
}

fn step_row(i: usize, id: &'static str, title: &'static str, done: bool, current: bool, cx: &App) -> Div {
    let index = if done { "✓".to_owned() } else { format!("{:02}", i + 1) };
    div()
        .flex()
        .items_center()
        .gap_3()
        .px_3()
        .py_2()
        .rounded_md()
        .child(crate::look::figure(15., cx).child(index))
        .child(title)
        .when(current, |row| {
            row.bg(cx.theme().primary)
                .text_color(cx.theme().primary_foreground)
                .font_weight(FontWeight::SEMIBOLD)
                .debug_selector(move || format!("guide-{id}"))
        })
}
