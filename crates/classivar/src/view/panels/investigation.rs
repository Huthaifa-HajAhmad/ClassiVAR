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
    pub(super) fn investigate_button(&self, cx: &mut Context<Self>) -> Div {
        tagged(
            "investigate".into(),
            Button::new("investigate").small().outline().label("Investigate").on_click(cx.listener(
                |this, _, _, cx| {
                    this.investigate();
                    cx.notify();
                },
            )),
        )
    }

    pub(super) fn investigation_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        if let Some(editor) = &self.investigation.editor {
            return self.observation_editor(editor, width, cx);
        }
        let back = self.back_button(
            ("investigation-back".into(), "investigation-back".into()),
            "Back to review".into(),
            |this| this.leave_investigation(),
            cx,
        );
        let count = self.review.observations.len();
        let mut body = div().flex().flex_col().gap_4().child(self.public_sources(cx));
        if let Some(index) = self.investigation.report {
            body = body.child(self.report_selector(index, cx)).child(self.report_details(index, cx));
        }
        body =
            body.child(page_part(format!("Observations · {count}"), cx).children(
                self.review.observations.iter().enumerate().map(|(i, item)| self.observation_row(i, item, cx)),
            ));
        let add = tagged(
            "add-observation".into(),
            Button::new("add-observation")
                .primary()
                .label(if count >= MAX_OBSERVATIONS { "Observation limit reached" } else { "Add observation" })
                .disabled(count >= MAX_OBSERVATIONS)
                .on_click(cx.listener(|this, _, window, cx| {
                    this.add_observation(None, None, window, cx);
                    cx.notify();
                })),
        );
        let resume =
            Button::new("my-review").outline().label("Review criteria").on_click(cx.listener(|this, _, _, cx| {
                this.set_guided(this.rules.path.is_some());
                cx.notify();
            }));
        let footer = div().child(add).child(div().flex_1()).child(tagged("resume-criteria".into(), resume));
        self.focus_page(
            width,
            Page {
                id: "investigation".into(),
                back,
                kicker: "Investigation".into(),
                title: crate::look::question()
                    .child(self.variant_name(cx).unwrap_or_else(|| "Observations".into()))
                    .into_any_element(),
                intro: None,
                body,
                footer: Some(footer),
            },
            cx,
        )
    }

    fn observation_row(&self, i: usize, item: &Observation, cx: &mut Context<Self>) -> Div {
        let edit = Button::new(SharedString::from(format!("edit-observation-{i}")))
            .small()
            .outline()
            .label("Edit")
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
        let add = Button::new("criterion-observation")
            .small()
            .outline()
            .label("Add observation")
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
