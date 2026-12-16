use super::*;
use crate::view::investigation::Editor;

pub(super) fn origin_label(origin: Origin) -> &'static str {
    match origin {
        Origin::Unknown => "Unknown",
        Origin::Documented => "Documented",
        Origin::Reconstructed => "Reconstructed",
    }
}

impl Workbench {
    pub(super) fn observation_editor(&self, editor: &Editor, width: f32, cx: &mut Context<Self>) -> AnyElement {
        let index = editor.index;
        let item = &self.review.observations[index];
        let back = self.back_button(
            ("observation-back".into(), "observation-back".into()),
            "Back to investigation".into(),
            |this| this.leave_investigation(),
            cx,
        );
        let fields = ["Source", "Observation", "My reasoning"].into_iter().zip(&editor.inputs).map(|(label, input)| {
            page_part(label, cx).child(tagged(format!("field-{label}"), Input::new(input).aria_label(label)))
        });
        let body = div()
            .flex()
            .flex_col()
            .gap(px(crate::look::space::XL))
            .children(fields)
            .child(self.origin_controls(index, item, cx))
            .child(self.criterion_links(index, item, cx));
        let title = item.report.map(|i| self.records[i].label.clone()).unwrap_or_else(|| "My observation".into());
        self.focus_page(
            width,
            Page {
                id: "observation-editor".into(),
                back,
                kicker: format!("Observation {}", index + 1),
                title: crate::look::title().child(title).into_any_element(),
                intro: None,
                body,
                footer: Some(self.observation_actions(editor, cx)),
            },
            cx,
        )
    }

    fn observation_actions(&self, editor: &Editor, cx: &mut Context<Self>) -> Div {
        let index = editor.index;
        let done = tagged(
            "observation-done".into(),
            crate::look::primary_button("observation-done", "Done").on_click(cx.listener(|this, _, _, cx| {
                this.leave_investigation();
                cx.notify();
            })),
        );
        let remove =
            crate::look::quiet_button("remove-observation", if editor.removing { "Confirm removal" } else { "Remove" })
                .on_click(cx.listener(move |this, _, _, cx| {
                    if let Some(editor) = &mut this.investigation.editor {
                        if editor.removing {
                            this.investigation.editor = None;
                            this.review.observations.remove(index);
                        } else {
                            editor.removing = true;
                        }
                    }
                    cx.notify();
                }));
        div().child(done).child(remove)
    }

    fn origin_controls(&self, index: usize, item: &Observation, cx: &mut Context<Self>) -> Div {
        let origins = [Origin::Unknown, Origin::Documented, Origin::Reconstructed].into_iter().map(|origin| {
            crate::look::segment(format!("origin-{origin:?}"), origin_label(origin), item.origin == origin, cx)
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.review.observations[index].origin = origin;
                    cx.notify();
                }))
        });
        let verify = crate::look::secondary_button(
            "verified-observation",
            if item.verified { "Independently verified" } else { "Mark as verified" },
            cx,
        )
        .small()
        .selected(item.verified)
        .toggled(item.verified)
        .when(item.verified, |b| b.border_color(crate::look::edge(cx)))
        .disabled(item.finding.trim().is_empty() || item.source.trim().is_empty())
        .on_click(cx.listener(move |this, _, _, cx| {
            let item = &mut this.review.observations[index];
            item.verified = !item.verified;
            cx.notify();
        }));
        page_part("Basis", cx).child(
            div()
                .flex()
                .flex_wrap()
                .items_center()
                .gap_2()
                .child(crate::look::segmented(origins, cx).flex_wrap())
                .child(verify),
        )
    }

    fn criterion_links(&self, index: usize, item: &Observation, cx: &mut Context<Self>) -> Div {
        let links = self.rules.criteria.iter().map(|c| {
            let code = &c.code;
            let linked = item.codes.contains(code);
            let label = if linked { format!("✓ {code}") } else { format!("+ {code}") };
            let row = div()
                .w_full()
                .flex()
                .items_center()
                .gap_2()
                .child(crate::look::figure(14., cx).w(px(82.)).child(label))
                .child(crate::look::body().flex_1().min_w_0().child(c.title.clone()));
            let button = Button::new(SharedString::from(format!("link-{code}")))
                .ghost()
                .rounded(px(8.))
                .w_full()
                .h_auto()
                .py_2()
                .selected(linked)
                .toggled(linked)
                .child(row)
                .accessibility_label(format!("Link {code} · {}", c.title))
                .on_click(cx.listener(move |this, _, _, cx| {
                    let codes = &mut this.review.observations[index].codes;
                    if !codes.remove(code) {
                        codes.insert(code.clone());
                    }
                    cx.notify();
                }));
            tagged(format!("observation-link-{code}"), button)
        });
        page_part("Related criteria", cx).child(div().flex().flex_col().gap_1().children(links))
    }
}
