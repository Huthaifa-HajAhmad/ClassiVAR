//! The pages of steps 1 and 2 (the variant; the condition and the gene), the foot
//! every step's page shares, the labs timeline page and the class strip of a narrow window.

use super::*;

impl Workbench {
    pub(super) fn history_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        let back = self.back_button(
            ("history-back".into(), "history-back".into()),
            "Back to review".into(),
            |this| this.review_layout.history_open = false,
            cx,
        );
        let body = self.timeline_stops(cx);
        self.focus_page(
            width,
            super::focus::Page {
                id: "labs-timeline".into(),
                back,
                kicker: "Earlier reports".into(),
                title: crate::look::title().child("Labs timeline").into_any_element(),
                intro: None,
                body,
                footer: None,
            },
            cx,
        )
    }

    /// Step 1 or 2: the variant, or the condition and the gene, on the shared page frame.
    pub(super) fn case_details_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        let step = self.step;
        let (title, body) = match step {
            Step::Variant => (
                if self.mode == Mode::ReportedVariant {
                    "Which variant did the lab report?"
                } else {
                    "Which variant are you reviewing?"
                },
                self.variant_step_body(cx),
            ),
            _ => ("Which condition, and does the gene cause it?", self.condition_step_body(cx)),
        };
        self.focus_page(
            width,
            super::focus::Page {
                id: format!("{}-page", step.id()),
                back: div(),
                kicker: step.kicker(),
                title: crate::look::title().child(title).into_any_element(),
                intro: None,
                body,
                footer: Some(self.step_footer(step, cx)),
            },
            cx,
        )
    }

    fn variant_step_body(&self, cx: &mut Context<Self>) -> Div {
        let reported = self.mode == Mode::ReportedVariant;
        div()
            .debug_selector(|| "case-panel".into())
            .flex()
            .flex_col()
            .gap(px(crate::look::space::XL))
            .child(self.variant_rows(cx))
            .when(self.variant.identity.is_none(), |d| d.child(self.variant_formats(cx)))
            .when(reported, |d| {
                d.debug_selector(|| "report-intake".into()).children(self.clinvar_import_row(false, cx))
            })
    }

    fn condition_step_body(&self, cx: &mut Context<Self>) -> Div {
        div()
            .debug_selector(|| "case-panel".into())
            .flex()
            .flex_col()
            .gap(px(crate::look::space::XL))
            .child(crate::look::form_section("Condition", true, cx).child(self.condition_rows(cx)))
            .child(self.gene_section("Gene–condition link", cx))
    }

    /// The foot of a step's page: Back to the step before (quiet), and the one primary
    /// action, Continue to the next step.
    pub(super) fn step_footer(&self, step: Step, cx: &mut Context<Self>) -> Div {
        let back = step.previous().map(|previous| {
            let id = format!("step-back-{}", step.id());
            super::focus::tagged(
                id.clone(),
                crate::look::quiet_button(id, previous.name())
                    .icon(Icon::new(IconName::ChevronLeft))
                    .accessibility_label(format!("Back to {}", previous.name()))
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.go_to(previous);
                        cx.notify();
                    })),
            )
        });
        let next = step.next().map(|next| {
            let id = format!("step-next-{}", step.id());
            super::focus::tagged(
                id.clone(),
                crate::look::primary_button(id, format!("Continue to {}", next.name()))
                    .icon(Icon::new(IconName::ChevronRight))
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.go_to(next);
                        cx.notify();
                    })),
            )
        });
        div().children(back).child(div().flex_1()).children(next)
    }

    /// The result on a narrow window, where the explanation does not fit beside the page:
    /// whose evidence it is, the class (or why it is withheld), and the review status.
    pub(super) fn compact_assessment(&self, result: &Assessment, cx: &mut Context<Self>) -> Div {
        let whose = match self.editing {
            Editing::Today => "Today (you)".to_string(),
            Editing::Record(i) => format!("{} · {}", self.records[i].label, self.records[i].year),
        };
        let label = match result.class() {
            Some(class) => div().child(format!("{} · {} points", class.label(), result.total_points)),
            None if result.has_evidence => {
                div().px_2().rounded_md().bg(warning_fill()).text_color(warning_ink()).child("Class withheld")
            }
            None => div().child("No class yet"),
        };
        crate::look::panel(cx)
            .debug_selector(|| "compact-assessment".into())
            .mx_4()
            .mb_3()
            .px_5()
            .py_2()
            .flex()
            .flex_wrap()
            .items_center()
            .gap_3()
            .child(crate::look::caption(cx).child(whose))
            .child(label.font_weight(FontWeight::SEMIBOLD))
            .when(result.class().is_none() && result.has_evidence, |strip| {
                strip.child(
                    crate::look::caption(cx)
                        .debug_selector(|| "compact-withheld-reason".into())
                        .child(super::review_summary::impact::withheld_reason(result)),
                )
            })
            .child(super::picture::status_pill(self.rules, cx))
            .child(div().flex_1())
            .child(super::focus::tagged(
                "compact-explanation".into(),
                crate::look::secondary_button("compact-explanation", "Open result", cx).small().on_click(cx.listener(
                    |this, _, _, cx| {
                        this.go_to(Step::Result);
                        cx.notify();
                    },
                )),
            ))
    }
}
