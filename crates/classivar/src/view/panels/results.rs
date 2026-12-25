//! The explanation pane, and the screen shown when the evidence cannot be scored.

use super::*;

impl Workbench {
    pub(super) fn results_panel(
        &self,
        result: &Assessment,
        reevaluation: Option<&Reevaluation>,
        incomplete: &[String],
        variant: Option<&str>,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let reported = self.mode == Mode::ReportedVariant;
        let body = div()
            .id("result")
            .track_scroll(&self.handles.result_scroll)
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .px_8()
            .pt_2()
            .pb_8()
            .flex()
            .flex_col()
            .gap_6();
        let details = if reported && self.comparison {
            body.children(self.reported_sections(reevaluation, incomplete, variant, cx)).into_any_element()
        } else {
            self.evidence_body(body, result, variant, cx)
        };
        crate::look::panel(cx)
            .flex_1()
            .min_w_0()
            .min_h_0()
            .overflow_hidden()
            .flex()
            .flex_col()
            .child(self.result_toolbar(reported, cx))
            .child(details)
            .into_any_element()
    }

    fn result_toolbar(&self, reported: bool, cx: &mut Context<Self>) -> Div {
        let picture_shown = !(reported && self.comparison);
        div()
            .flex_none()
            .flex()
            .items_center()
            .flex_wrap()
            .gap_3()
            .px_6()
            .pt_4()
            .pb_2()
            .when(reported, |pane| pane.child(self.result_tabs(cx)))
            .when(!reported, |pane| pane.child(crate::look::eyebrow("Explanation", cx)))
            .child(div().flex_1())
            .when(picture_shown, |pane| pane.child(self.picture_switch(cx)))
            .child(
                div().debug_selector(|| "reading-view".into()).child(
                    crate::look::quiet_button(
                        "reading-view",
                        if self.reading() { "Back to Criteria" } else { "Expand" },
                    )
                    .small()
                    .icon(Icon::new(if self.reading() { IconName::Minimize } else { IconName::Maximize }))
                    .accessibility_label(if self.reading() { "Back to Criteria" } else { "Open the Result step" })
                    .on_click(cx.listener(|this, _, _, cx| {
                        let to = if this.reading() { Step::Criteria } else { Step::Result };
                        this.go_to(to);
                        cx.notify();
                    })),
                ),
            )
    }

    fn result_tabs(&self, cx: &mut Context<Self>) -> Div {
        let mut tabs = Vec::new();
        for (id, label, comparison) in [("view-evidence", "Evidence", false), ("view-compare", "Compare reports", true)]
        {
            tabs.push(div().debug_selector(|| id.into()).child(
                crate::look::segment(id, label, self.comparison == comparison, cx).on_click(cx.listener(
                    move |this, _, _, cx| {
                        this.comparison = comparison;
                        this.hovered = None;
                        this.handles.result_scroll.set_offset(point(px(0.), px(0.)));
                        this.preview = false;
                        cx.notify();
                    },
                )),
            ));
        }
        crate::look::segmented(tabs, cx)
    }

    fn evidence_body(
        &self,
        body: Stateful<Div>,
        result: &Assessment,
        variant: Option<&str>,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        body.child(self.hero(result, variant, cx))
            .when(!self.review_first(), |body| body.children(self.review_strip(cx)))
            .child(self.explanation_grid(result, variant, cx))
            .when(classivar_core::combining_table::explain::is_shown(result), |body| {
                body.child(self.table_disclosure(result, cx))
            })
            .into_any_element()
    }

    /// The sections under the class. They flow into two columns when the stage has
    /// room (a wide or maximized window) and stack in one column when it does not.
    fn explanation_grid(&self, result: &Assessment, variant: Option<&str>, cx: &mut Context<Self>) -> Div {
        let cell = |section: Div| section.flex_grow(1.).flex_basis(px(440.)).min_w_0();
        div()
            .flex()
            .flex_wrap()
            .gap_x(px(crate::look::space::XXL))
            .gap_y_6()
            // With a class, the breakdown sits with the class itself (`class_with_breakdown`).
            .when(!result.items.is_empty() && result.class().is_none(), |grid| {
                grid.child(cell(explanation_section("What it is made of").child(self.makeup(result, cx))))
            })
            .when(result.class().is_some(), |grid| {
                grid.child(cell(explanation_section("What would change it").child(self.what_changes(result, cx))))
            })
            .when(result.class().is_none() && result.has_evidence, |grid| {
                grid.child(cell(
                    crate::look::caption(cx)
                        .child("Resolve the withheld result above to see what would change the class."),
                ))
            })
            .when_some(self.has_case_data(cx).then(|| self.notes(result, variant, cx)).flatten(), |grid, notes| {
                grid.child(cell(explanation_section("Notes on this result").child(notes)))
            })
            .when(result.class().is_some(), |grid| {
                grid.child(cell(
                    explanation_section("About these rules")
                        .child(crate::look::caption(cx).child(rules_about_text(self.rules))),
                ))
            })
    }

    /// The class and what it is made of, read together: side by side when the pane has
    /// room, the evidence in the wider column; the breakdown under the class when not.
    pub(super) fn class_with_breakdown(&self, result: &Assessment, class: Class, cx: &mut Context<Self>) -> Div {
        let width = self.stage.width.get();
        let gap = crate::look::space::XXL;
        let side_by_side = width >= 880.;
        let picture_width = if side_by_side { (width - gap) * 0.4 } else { width };
        let picture =
            div().debug_selector(|| "result-class".into()).child(self.signature(result, class, picture_width, cx));
        let breakdown = explanation_section("What it is made of")
            .pt_0()
            .debug_selector(|| "result-breakdown".into())
            .child(self.makeup(result, cx));
        if side_by_side {
            div()
                .flex()
                .items_start()
                .gap(px(gap))
                .child(picture.w(px(picture_width)).flex_none())
                .child(breakdown.flex_1().min_w_0())
        } else {
            div().flex().flex_col().gap_6().child(picture).child(breakdown)
        }
    }

    fn table_disclosure(&self, result: &Assessment, cx: &mut Context<Self>) -> Div {
        let label =
            if self.review_layout.table_open { "Hide 2015 combining table" } else { "Show 2015 combining table" };
        let button = crate::look::quiet_button("combining-table-toggle", label)
            .small()
            .toggled(self.review_layout.table_open)
            .on_click(cx.listener(|this, _, _, cx| {
                this.review_layout.table_open = !this.review_layout.table_open;
                cx.notify();
            }));
        div()
            .w_full()
            .flex()
            .flex_col()
            .gap_4()
            .child(super::focus::tagged("combining-table-toggle".into(), button))
            .when(self.review_layout.table_open, |body| body.child(self.combining_table(result, cx)))
    }

    /// What a reported variant adds under the result: the verdict, what changed, the
    /// history table, today's notes while a record is edited, and the VUS tier reference.
    fn reported_sections(
        &self,
        reevaluation: Option<&Reevaluation>,
        incomplete: &[String],
        variant: Option<&str>,
        cx: &mut Context<Self>,
    ) -> Vec<Div> {
        let mut sections = vec![explanation_section("Verdict against the compared report").child(self.verdict_card(
            reevaluation.filter(|_| incomplete.is_empty()),
            incomplete,
            cx,
        ))];
        if let Some(re) = reevaluation {
            if let Some(focus) = self.report_focus(re, cx) {
                sections.insert(0, focus);
            }
            if incomplete.is_empty() && re.latest_index.is_some() && re.verdict.is_some() {
                sections.push(
                    explanation_section("How the compared report differs from today").child(self.reasons_list(re, cx)),
                );
            }
            if !re.records.is_empty() {
                if re.today.as_ref().is_ok_and(|today| today.class().is_some()) {
                    sections.push(explanation_section("Records against today, in points").child(self.timeline(re, cx)));
                }
                sections.push(
                    explanation_section("History against today's rules")
                        .child(crate::look::card(cx).p_4().child(self.history_table(re, cx))),
                );
            }
            // Today's own notes stay visible while a record is being edited.
            if let (Editing::Record(_), Ok(today)) = (self.editing, &re.today)
                && let Some(notes) = self.notes(today, variant, cx)
            {
                sections.push(explanation_section("Notes on your evidence").child(notes));
            }
        }
        if self.records.iter().any(|r| r.class == Some(Class::Vus)) {
            sections.push(explanation_section("What the VUS sub-tiers mean").child(self.tier_reference(cx)));
        }
        sections
    }

    pub(super) fn error_screen(&self, message: String, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme();
        let (background, foreground) = (theme.background, theme.foreground);
        div()
            .size_full()
            .flex()
            .flex_col()
            .gap_3()
            .p(px(crate::look::space::XL))
            .bg(background)
            .text_color(foreground)
            .child(notice(message, warning_fill(), warning_ink()))
            .child(crate::look::quiet_button("error-clear", "Clear this evidence").small().on_click(cx.listener(
                |this, _, _, cx| {
                    let scope = this.editing;
                    this.evidence_mut(scope).clear();
                    cx.notify();
                },
            )))
            .into_any_element()
    }
}
