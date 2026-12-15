//! The right panel: the case form and the criteria list, or one focus page in their
//! place (the gene sources, a strength guide, a criterion's page, an open helper).

use super::*;

impl Workbench {
    pub(super) fn criteria_panel(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        if self.review_layout.primer {
            return self.primer_page(width, cx);
        }
        if let Some(page) = self.focus_for(width, cx) {
            return page;
        }
        if self.review_layout.summary {
            return self.review_summary_page(width, cx);
        }
        // Each step shows its own page. An earlier lab's record is chosen on Evidence
        // and its criteria are set on Criteria, like today's.
        match self.step {
            Step::Variant | Step::Condition => return self.case_details_page(width, cx),
            Step::Evidence => return self.investigation_page(width, cx),
            Step::Criteria | Step::Result => {}
        }
        self.stage.page.borrow_mut().clear();
        let list = div()
            .id("criteria")
            .track_scroll(&self.handles.criteria_scroll)
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .px(px(24. * crate::settings::current(cx).density.scale()))
            .py(px(20. * crate::settings::current(cx).density.scale()))
            .flex()
            .flex_col()
            .gap_4();
        // In the guided review the open question comes first and the case form follows it.
        let list = match self.guided_path() {
            Some((path, index)) => list.child(self.guided_body(path, index, cx)),
            // Child 1: the category chips under the picture scroll the sheet here.
            None => list
                // A lab's record, or today's with the case's reports to copy from.
                .when(self.editing != Editing::Today || !self.records.is_empty(), |list| {
                    list.child(self.records_bar(cx))
                })
                .child(self.criteria_bar(cx))
                .child(self.criteria_tabs(cx)),
        };

        crate::look::panel(cx)
            .debug_selector(|| "review-editor".into())
            .flex()
            .flex_col()
            .w(px(width))
            .h_full()
            .flex_none()
            .overflow_hidden()
            .child(if self.review_first() { self.review_header(cx) } else { self.criteria_header(cx) })
            .child(list)
            .when_some(self.guided_path(), |panel, (path, index)| panel.child(self.guided_nav(index, path.len(), cx)))
            .into_any_element()
    }

    /// The page that takes the panel, if one is open: the gene sources first, then the
    /// strength guide (today's evidence only), a criterion's page, and an open helper.
    fn focus_for(&self, width: f32, cx: &mut Context<Self>) -> Option<AnyElement> {
        if let Some(sources) = self.gene_drawer(cx) {
            return Some(
                crate::look::panel(cx)
                    .flex()
                    .flex_col()
                    .w(px(width))
                    .h_full()
                    .flex_none()
                    .overflow_hidden()
                    .child(sources)
                    .into_any_element(),
            );
        }
        let guided = self.guide_open.as_deref().filter(|_| self.editing == Editing::Today);
        if let Some(c) = guided.and_then(|code| self.rules.criterion(code)) {
            return Some(self.guide_page(c, width, cx));
        }
        if let Some(c) = self.about.as_deref().and_then(|code| self.rules.criterion(code)) {
            return Some(self.criterion_page(c, width, cx));
        }
        self.helper_page(width, cx)
    }

    /// The path and the open step when the guided review shows (today's evidence only).
    fn guided_path(&self) -> Option<(&'static [classivar_core::rules::ReviewStep], usize)> {
        let path = self.rules.path.as_deref()?;
        self.guided.filter(|_| self.editing == Editing::Today && !path.is_empty()).map(|index| (path, index))
    }

    /// Guided or Free, when the rules have a path. Both edit the same evidence.
    fn guided_switch(&self, cx: &mut Context<Self>) -> Option<Div> {
        self.rules.path.as_ref()?;
        let guided = self.guided.is_some();
        let segment = |id: &str, label: &str, chosen: bool, on: bool, cx: &mut Context<Self>| {
            let button = crate::look::segment(id.to_string(), label.to_string(), chosen, cx)
                .accessibility_label(format!(
                    "{label} review: {}",
                    if on { "one step at a time" } else { "every criterion by kind" }
                ))
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.set_guided(on);
                    cx.notify();
                }));
            super::focus::tagged(id.to_string(), button)
        };
        let segments =
            [segment("mode-guided", "Guided", guided, true, cx), segment("mode-free", "Free", !guided, false, cx)];
        Some(crate::look::segmented(segments, cx))
    }

    /// The title of the list: whose evidence is being edited, with the lab's name.
    fn criteria_header(&self, cx: &mut Context<Self>) -> Div {
        let border = cx.theme().border;
        let whose = match self.editing {
            Editing::Today => "Today (you)".to_string(),
            Editing::Record(i) => format!("Reconstructing {} · {}", self.records[i].label, self.records[i].year),
        };
        div()
            .flex()
            .flex_col()
            .gap_1()
            .px_6()
            .pt_4()
            .pb_3()
            .border_b_1()
            .border_color(border)
            .child(crate::look::eyebrow(format!("{} · {whose}", self.step.kicker()), cx))
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .flex_wrap()
                    .child(self.investigate_button(cx))
                    .when(self.editing == Editing::Today, |row| row.children(self.guided_switch(cx)))
                    .when(self.editing != Editing::Today, |row| row.child(back_to_today(cx))),
            )
    }

    /// Today's review header, one row: how far the review is and the Guided/Free switch.
    /// The questions need the height more than a title does.
    fn review_header(&self, cx: &mut Context<Self>) -> Div {
        let row = div()
            .flex()
            .items_center()
            .gap_2()
            .flex_wrap()
            .child(div().flex_1().min_w_0().child(self.review_progress(true, cx)))
            .children(self.guided_switch(cx));
        div()
            .flex()
            .flex_col()
            .gap_1()
            .px(px(24. * crate::settings::current(cx).density.scale()))
            .py_3()
            .border_b_1()
            .border_color(cx.theme().border)
            .child(crate::look::eyebrow(self.step.kicker(), cx))
            .child(row)
    }
}

/// Leaves a lab's reconstruction for the curator's own evidence.
fn back_to_today(cx: &mut Context<Workbench>) -> Div {
    super::focus::tagged(
        "back-to-today".into(),
        crate::look::secondary_button("back-to-today", "Back to my assessment", cx).small().on_click(cx.listener(
            |this, _, _, cx| {
                this.inspected = None;
                this.preview = false;
                this.editing = Editing::Today;
                cx.notify();
            },
        )),
    )
}
