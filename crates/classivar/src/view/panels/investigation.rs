//! Read original reports, record observations, and follow links to the curator's decisions.
use super::focus::{Page, page_part, reading, tagged};
use super::*;
use classivar_core::case::{MAX_OBSERVATIONS, Observation, Origin};
mod editor;
mod matrix;
mod public;
mod reports;
mod summary;

impl Workbench {
    /// A way back to Evidence from a page that is not a step (a lab's record, the summary).
    pub(super) fn investigate_button(&self, cx: &mut Context<Self>) -> Div {
        tagged(
            "investigate".into(),
            crate::look::quiet_button("investigate", "Evidence")
                .small()
                .icon(Icon::new(IconName::ChevronLeft))
                .on_click(cx.listener(|this, _, _, cx| {
                    this.investigate();
                    cx.notify();
                })),
        )
    }

    /// Step 3: what is known about the variant. Public sources, the lab reports, and
    /// the observations the curator kept. Nothing here counts toward the class.
    pub(super) fn investigation_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        if let Some(editor) = &self.investigation.editor {
            return self.observation_editor(editor, width, cx);
        }
        let count = self.review.observations.len();
        let gap = px(crate::look::space::XL);
        let mut reports =
            crate::look::form_section("Lab reports", false, cx).children(self.clinvar_import_row(false, cx));
        // With no report chosen yet (a case just opened) or the chosen one deleted, the
        // latest report shows, so the reports are never hidden while the case has some.
        let chosen = self.investigation.report.filter(|&i| i < self.records.len());
        let report = chosen.or_else(|| (!self.records.is_empty()).then(|| self.selected_latest().unwrap_or(0)));
        if let Some(index) = report {
            reports = reports
                .child(self.report_selector(index, cx))
                .when(self.editing == Editing::Record(index), |d| d.child(self.record_detail(index, cx)))
                .child(self.report_details(index, cx));
        }
        reports = reports.child(div().flex().child(self.add_record_button(cx)));
        let add = tagged(
            "add-observation".into(),
            crate::look::secondary_button(
                "add-observation",
                if count >= MAX_OBSERVATIONS { "Observation limit reached" } else { "Add observation" },
                cx,
            )
            .small()
            .icon(Icon::new(IconName::Plus))
            .disabled(count >= MAX_OBSERVATIONS)
            .on_click(cx.listener(|this, _, window, cx| {
                this.add_observation(None, None, window, cx);
                cx.notify();
            })),
        );
        let observations = crate::look::form_section(&format!("Observations · {count}"), false, cx)
            .children(self.review.observations.iter().enumerate().map(|(i, item)| self.observation_row(i, item, cx)))
            .child(div().flex().child(add));
        let body = div().flex().flex_col().gap(gap).child(self.public_sources(cx)).child(reports).child(observations);
        self.focus_page(
            width,
            Page {
                id: "investigation".into(),
                back: div(),
                kicker: Step::Evidence.kicker(),
                title: crate::look::title().child("What is known about this variant?").into_any_element(),
                intro: None,
                body,
                footer: Some(self.step_footer(Step::Evidence, cx)),
            },
            cx,
        )
    }

    fn observation_row(&self, i: usize, item: &Observation, cx: &mut Context<Self>) -> Div {
        let edit = crate::look::quiet_button(SharedString::from(format!("edit-observation-{i}")), "Edit")
            .small()
            .accessibility_label(format!("Edit observation {}", i + 1))
            .on_click(cx.listener(move |this, _, window, cx| {
                this.edit_observation(i, window, cx);
                cx.notify();
            }));
        let row = self.finding_details(item, cx);
        let mut links = div().flex().flex_wrap().gap_2().child(edit);
        for code in &item.codes {
            let key = code.clone();
            links = links.child(
                Button::new(SharedString::from(format!("observation-{i}-{code}")))
                    .small()
                    .label(code.clone())
                    .accessibility_label(format!("Review criterion {code}"))
                    .disabled(self.rules.criterion(code).is_none())
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.set_guided(this.rules.path.is_some());
                        this.about = Some(key.clone());
                        cx.notify();
                    })),
            );
        }
        row.child(links)
    }

    pub(super) fn linked_observations(&self, c: &Criterion, cx: &mut Context<Self>) -> Div {
        let items: Vec<_> = self.review.observations.iter().filter(|item| item.codes.contains(&c.code)).collect();
        let code = c.code.clone();
        let report = match self.editing {
            Editing::Today => None,
            Editing::Record(i) => Some(i),
        };
        let add = crate::look::secondary_button("criterion-observation", "Add observation", cx)
            .small()
            .disabled(self.review.observations.len() >= MAX_OBSERVATIONS)
            .on_click(cx.listener(move |this, _, window, cx| {
                this.investigate();
                this.add_observation(report, Some(code.clone()), window, cx);
                cx.notify();
            }));
        page_part(format!("Observations · {}", items.len()), cx)
            .children(items.into_iter().map(|item| self.finding_details(item, cx)))
            .child(add)
    }
}
