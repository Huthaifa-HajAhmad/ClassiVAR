use super::*;

impl Workbench {
    pub(super) fn report_focus(&self, re: &Reevaluation, cx: &mut Context<Self>) -> Option<Div> {
        let index = re.latest_index?;
        let record = re.records.get(index)?;
        let mut rows = div().flex().flex_col().gap_1();
        let mut count = 0;
        for row in &re.rows {
            let earlier = row.cells[index];
            let today = row.cells[re.records.len()];
            if earlier != today {
                count += 1;
                rows = rows.child(change_row(&row.code, earlier.map(|s| s.label()), today.map(|s| s.label()), cx));
            }
        }
        let muted = cx.theme().muted_foreground;
        Some(
            div()
                .flex()
                .flex_col()
                .gap_4()
                .child(
                    div()
                        .flex()
                        .flex_wrap()
                        .items_center()
                        .justify_between()
                        .gap_3()
                        .child(div().text_xl().font_weight(FontWeight::SEMIBOLD).child("Compare a report with today"))
                        .when(self.comparable_reports().len() > 1, |head| head.child(self.report_picker(cx))),
                )
                .child(report_outcomes(record, re, cx))
                .child(div().flex().child(super::picture::status_pill(self.rules, cx)))
                .when(count > 0, |panel| {
                    panel.child(crate::look::eyebrow(format!("Differences as entered · {count}"), cx)).child(rows)
                })
                .when(count == 0, |panel| {
                    let detail = if re.rows.iter().any(|row| row.cells[index].is_some()) {
                        "The entered criteria and strengths match."
                    } else {
                        "No criteria to compare."
                    };
                    panel.child(caption(muted).child(detail))
                }),
        )
    }

    /// One segment per report that may be compared. Choosing one sets the compared report, which is saved with the case.
    fn report_picker(&self, cx: &mut Context<Self>) -> Div {
        let selected = self.selected_latest();
        let mut choices = Vec::new();
        for i in self.comparable_reports() {
            let entry = &self.records[i];
            let label = format!("{} · {}", entry.label, entry.year);
            choices.push(div().debug_selector(|| format!("report-{i}")).child(
                crate::look::segment(format!("compare-record-{i}"), label, selected == Some(i), cx).on_click(
                    cx.listener(move |this, _, _, cx| {
                        this.latest_choice = Some(i);
                        cx.notify();
                    }),
                ),
            ));
        }
        crate::look::segmented(choices, cx).flex_wrap()
    }
}

/// One changed criterion: its code, what the report used, and what today uses.
fn change_row(code: &str, earlier: Option<&str>, today: Option<&str>, cx: &App) -> Div {
    let theme = cx.theme();
    let (ink, muted) = (theme.foreground, theme.muted_foreground);
    let strength = |text: Option<&str>, colour: Hsla| {
        div()
            .flex_1()
            .text_sm()
            .text_color(if text.is_some() { colour } else { muted })
            .child(text.unwrap_or("Unlisted").to_owned())
    };
    crate::look::card(cx)
        .py_2()
        .flex()
        .items_center()
        .gap_3()
        .child(crate::look::figure(12., cx).w(px(56.)).child(code.to_owned()))
        .child(strength(earlier, muted))
        .child(crate::look::figure(13., cx).text_color(muted).child("→"))
        .child(strength(today, ink).font_weight(FontWeight::SEMIBOLD))
}

/// The words of one tile: the engine's total, or `none` when the report has no counted criteria.
fn outcome_text(result: &Result<classivar_core::Assessment, classivar_core::AssessError>, none: &str) -> String {
    match result {
        Ok(a) if !a.has_evidence => none.to_string(),
        other => Workbench::total_text(other),
    }
}

/// Does the engine give a class for this report or for today's evidence?
/// What the lab said, what its own evidence gives under the loaded rules, and what today gives.
fn report_outcomes(record: &classivar_core::Rescored, re: &Reevaluation, cx: &Context<Workbench>) -> Div {
    let mut outcomes = div().flex().flex_wrap().gap_3();
    for (label, value) in [
        ("Lab reported", record.reported_class.label().to_owned()),
        ("Reconstruction", outcome_text(&record.assessment, "No criteria entered")),
        ("Today's evidence", outcome_text(&re.today, "No criteria applied")),
    ] {
        outcomes = outcomes.child(
            crate::look::card(cx)
                .flex_1()
                .min_w(px(150.))
                .flex()
                .flex_col()
                .gap_1()
                .child(crate::look::eyebrow(label, cx))
                .child(div().text_lg().font_weight(FontWeight::SEMIBOLD).child(value)),
        );
    }
    outcomes
}
