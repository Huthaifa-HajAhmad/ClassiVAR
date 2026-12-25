//! The bar of earlier records and the detail of the open record.

use std::rc::Rc;

use super::report_picker::{MENU_FROM, Pick};
use super::*;

impl Workbench {
    pub(super) fn records_bar(&self, cx: &mut Context<Self>) -> AnyElement {
        let detail = match self.editing {
            Editing::Record(i) => self.record_detail(i, cx),
            Editing::Today => self.today_detail(cx),
        };
        div()
            .flex()
            .flex_col()
            .gap_2()
            .when(!self.stage.rail_shown.get(), |d| d.child(self.record_chips(cx)))
            .child(detail)
            .into_any_element()
    }

    /// Whose criteria the list shows: today's or an earlier record's. A few records are
    /// chips; a long list (an import of many labs) is a menu. Then the Add button.
    fn record_chips(&self, cx: &mut Context<Self>) -> Div {
        let pick: Pick = Rc::new(|this, choice, window, cx| match choice {
            Some(i) => this.show_record(i, window, cx),
            None => {
                this.inspected = None;
                this.preview = false;
                this.editing = Editing::Today;
            }
        });
        let chosen = match self.editing {
            Editing::Record(i) => Some(i),
            Editing::Today => None,
        };
        let picker = if self.records.len() >= MENU_FROM {
            div().flex().debug_selector(|| "record-menu".into()).child(self.report_menu(
                "record-menu",
                chosen,
                true,
                pick,
                cx,
            ))
        } else {
            div()
                .flex()
                .child(crate::look::segmented(self.report_segments("record", chosen, true, &pick, cx), cx).flex_wrap())
        };
        // With no earlier report there is nothing to choose: today's is the only one.
        div()
            .flex()
            .flex_col()
            .gap_2()
            .when(!self.records.is_empty(), |d| d.child(picker))
            .child(div().flex().child(self.add_record_button(cx)))
    }

    /// Add a lab's report by hand; it opens at once.
    pub(super) fn add_record_button(&self, cx: &mut Context<Self>) -> Button {
        crate::look::secondary_button("record-add", "Add record", cx).icon(Icon::new(IconName::Plus)).small().on_click(
            cx.listener(|this, _, window, cx| {
                this.add_record(window, cx);
                cx.notify();
            }),
        )
    }

    /// Choose a report to compare or copy.
    fn today_detail(&self, cx: &mut Context<Self>) -> AnyElement {
        div()
            .flex()
            .items_center()
            .flex_wrap()
            .gap_2()
            .when(self.comparable_reports().len() > 1, |d| {
                let choices = self.comparable_reports().into_iter().map(|i| {
                    let r = &self.records[i];
                    crate::look::segment(
                        format!("latest-choice-{i}"),
                        format!("{} / {}", r.label, r.year),
                        self.selected_latest() == Some(i),
                        cx,
                    )
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.latest_choice = Some(i);
                        cx.notify();
                    }))
                });
                d.child(crate::look::eyebrow("Compare with", cx)).child(crate::look::segmented(choices, cx).flex_wrap())
            })
            .when_some(self.selected_latest().filter(|&i| !self.records[i].evidence.is_empty()), |d, i| {
                d.child(super::focus::tagged(
                    "copy-latest".into(),
                    crate::look::secondary_button(
                        "copy-latest",
                        format!("Copy evidence from {}", self.records[i].label),
                        cx,
                    )
                    .icon(Icon::new(IconName::Copy))
                    .small()
                    .on_click(cx.listener(|this, _, _, cx| {
                        if this.today.is_empty() {
                            this.start_from_latest();
                        } else {
                            this.ask(Confirm::StartFromLatest);
                        }
                        cx.notify();
                    })),
                ))
            })
            .into_any_element()
    }

    /// The name, class, year and VUS tier one earlier record reported.
    pub(super) fn record_detail(&self, i: usize, cx: &mut Context<Self>) -> AnyElement {
        let muted = cx.theme().muted_foreground;
        let record = &self.records[i];
        let remove_label = record.label.clone();
        let remove = crate::look::quiet_button(format!("record-remove-{i}"), "Remove record")
            .icon(Icon::new(IconName::Delete))
            .small()
            .text_color(muted)
            .on_click(cx.listener(move |this, _, _, cx| {
                this.ask(Confirm::RemoveRecord(i, remove_label.clone()));
                cx.notify();
            }));
        let date = div()
            .flex()
            .flex_wrap()
            .items_center()
            .justify_between()
            .gap_2()
            .w_full()
            .child(self.record_year_buttons(i, cx).debug_selector(|| "record-year".into()))
            .child(div().flex_none().debug_selector(|| "record-remove".into()).child(remove));
        crate::look::card(cx)
            .debug_selector(|| "record-detail".into())
            .flex()
            .flex_col()
            .gap_3()
            .child(form_row("Lab or source", self.lab_box(i, cx), cx))
            .child(form_row("It reported", self.record_class_buttons(i, cx), cx))
            .when(record.class.is_none(), |d| {
                d.child(form_row(
                    "",
                    crate::look::caption(cx).child("Choose the class it reported to get a verdict."),
                    cx,
                ))
            })
            .when(record.class == Some(Class::Vus), |d| d.child(form_row("Tier it named", self.tier_menu(i, cx), cx)))
            .child(self.record_condition_rows(i, cx))
            .child(form_row("Report date", date, cx))
            .into_any_element()
    }

    /// The class the record reported, as one segmented control.
    fn record_class_buttons(&self, i: usize, cx: &mut Context<Self>) -> Div {
        let record = &self.records[i];
        let mut segments = Vec::new();
        for class in CLASSES {
            segments.push(
                crate::look::segment(
                    format!("class-{i}-{}", class.short()),
                    class.short(),
                    record.class == Some(class),
                    cx,
                )
                .accessibility_label(format!("This record reported {}", class.label()))
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.records[i].class = Some(class);
                    if class != Class::Vus {
                        // A sub-tier only makes sense for a VUS.
                        this.records[i].tier = None;
                    }
                    cx.notify();
                })),
            );
        }
        crate::look::segmented(segments, cx)
    }

    /// The year: one step at a time on either side of the year menu, within the range the case file accepts.
    fn record_year_buttons(&self, i: usize, cx: &mut Context<Self>) -> Div {
        if self.records[i].source.is_some() {
            return div().child(crate::look::figure(14., cx).child(self.records[i].year.to_string()));
        }
        let step = |id: String, glyph: &'static str, label: &'static str, change: i16, cx: &mut Context<Self>| {
            crate::look::quiet_button(id, glyph).accessibility_label(label).small().on_click(cx.listener(
                move |this, _, _, cx| {
                    let year = &mut this.records[i].year;
                    // The first press on an unknown date starts at this year; later presses step from there.
                    let next = year
                        .known_year()
                        .map_or(classivar_sources::current_year(), |known| known.saturating_add_signed(change));
                    *year = ReportDate::year(next);
                    cx.notify();
                },
            ))
        };
        let earlier = step(format!("year-down-{i}"), "−", "One year earlier", -1, cx);
        let later = step(format!("year-up-{i}"), "+", "One year later", 1, cx);
        crate::look::segmented([earlier.into_any_element(), self.year_menu(i, cx), later.into_any_element()], cx)
    }
}

/// The width of a form's label column: room for the longest label ("Causes the disease?") on one line.
const FORM_LABEL_WIDTH: f32 = 112.;

/// Keep labels aligned when space permits. In the narrow sheet, put the control
/// below the label so the whole row is available to the buttons.
pub(super) fn form_row(label: &'static str, control: impl IntoElement, cx: &App) -> Div {
    let scale = crate::settings::current(cx).text_size.scale();
    div()
        .flex()
        .flex_wrap()
        .items_center()
        .gap_x_3()
        .gap_y_1()
        .child(
            div()
                .w(px(FORM_LABEL_WIDTH * scale))
                .flex_none()
                .debug_selector(move || format!("form-label-{label}"))
                .child(crate::look::eyebrow(label, cx)),
        )
        .child(
            div()
                .flex_basis(px(228. * scale))
                .flex_grow(1.)
                .min_w_0()
                .debug_selector(move || format!("form-control-{label}"))
                .flex()
                .child(control),
        )
}
