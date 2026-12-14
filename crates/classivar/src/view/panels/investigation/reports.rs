use super::*;
use classivar_core::ConditionMatch;

impl Workbench {
    pub(super) fn report_selector(&self, index: usize, cx: &mut Context<Self>) -> Div {
        let choices = self.records.iter().enumerate().map(|(i, record)| {
            let label = format!("{} · {}", record.label, record.year);
            crate::look::segment(format!("investigate-report-{i}"), label, i == index, cx).on_click(cx.listener(
                move |this, _, _, cx| {
                    this.investigation.report = Some(i);
                    this.investigation.compare = None;
                    cx.notify();
                },
            ))
        });
        page_part("Reports", cx).child(div().flex().flex_wrap().gap_1().children(choices))
    }

    pub(super) fn report_details(&self, index: usize, cx: &mut Context<Self>) -> Div {
        let record = &self.records[index];
        let condition = record.condition.as_ref().map_or("Condition unknown", |c| &c.name);
        let mut panel =
            div().flex().flex_col().gap_3().child(reading(condition.to_owned())).when_some(record.class, |d, class| {
                d.child(
                    div()
                        .flex()
                        .flex_wrap()
                        .gap_2()
                        .child(class_badge(class, self.rules, "Reported · ", cx.theme().border, cx.theme().is_dark()))
                        .child(super::super::picture::status_pill(self.rules, cx)),
                )
            });
        if let Some(source) = &record.source {
            panel = panel.child(self.source_details(index, source, cx));
        }
        panel
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .gap_2()
                    .child(
                        Button::new("record-finding")
                            .small()
                            .outline()
                            .label("Add report observation")
                            .disabled(self.review.observations.len() >= MAX_OBSERVATIONS)
                            .on_click(cx.listener(move |this, _, window, cx| {
                                this.add_observation(Some(index), None, window, cx);
                                cx.notify();
                            })),
                    )
                    .child(Button::new("reconstruct").small().outline().label("Reconstruct criteria").on_click(
                        cx.listener(move |this, _, window, cx| {
                            this.mode = Mode::ReportedVariant;
                            this.show_record(index, window, cx);
                            cx.notify();
                        }),
                    )),
            )
            .child(self.compare_reports(index, cx))
    }

    fn source_details(&self, index: usize, source: &RecordSource, cx: &mut Context<Self>) -> Div {
        let mut links = div().flex().flex_wrap().gap_1();
        for id in &source.pubmed_ids {
            let url = format!("https://pubmed.ncbi.nlm.nih.gov/{id}/");
            links = links.child(
                Button::new(SharedString::from(format!("pubmed-{id}")))
                    .small()
                    .outline()
                    .label(format!("PubMed {id}"))
                    .on_click(move |_, _, cx| cx.open_url(&url)),
            );
        }
        let date = source.last_evaluated.as_deref().unwrap_or("Date unknown");

        div()
            .debug_selector(|| "submission-source".into())
            .flex()
            .flex_col()
            .gap_2()
            .child(reading(format!("{} · {date} · {}", source.accession, source.review_status)))
            .child(self.mentioned_criteria(index, source, cx))
            .when(!source.narrative.is_empty(), |panel| {
                panel.child(tagged(
                    "capture-narrative".into(),
                    Button::new("capture-narrative")
                        .small()
                        .outline()
                        .label("Capture explanation")
                        .disabled(self.review.observations.len() >= MAX_OBSERVATIONS)
                        .on_click(cx.listener(move |this, _, window, cx| {
                            let Some(source) = &this.records[index].source else { return };
                            let item = Observation {
                                report: Some(index),
                                source: source.accession.clone(),
                                finding: source.narrative.clone(),
                                origin: Origin::Documented,
                                ..Default::default()
                            };
                            this.begin_observation(item, window, cx);
                            cx.notify();
                        })),
                ))
            })
            .child(page_part("Submitter’s explanation", cx).child(reading(if source.narrative.is_empty() {
                "Unavailable in this record".to_owned()
            } else {
                source.narrative.clone()
            })))
            .child(links)
    }

    fn mentioned_criteria(&self, index: usize, source: &RecordSource, cx: &mut Context<Self>) -> Div {
        let panel = page_part("Criteria mentioned", cx);
        let Some(codes) = source.stated_criteria.as_deref() else {
            return panel.child(reading("None identified"));
        };
        let buttons = codes.split(", ").enumerate().map(|(n, token)| {
            let code = token.split('_').next().unwrap_or_default().to_ascii_uppercase();
            let Some(criterion) = self.rules.criterion(&code) else { return reading(token.to_owned()) };
            let label = match self.records[index].evidence.get(&code) {
                Some(choice) => format!("{token} · Entered at {}", choice.strength.label()),
                None => token.to_owned(),
            };
            tagged(
                format!("mentioned-{token}"),
                Button::new(SharedString::from(format!("mention-{n}")))
                    .small()
                    .outline()
                    .label(label)
                    .accessibility_label(format!("Review {token} for this report · {}", criterion.title))
                    .on_click(cx.listener(move |this, _, window, cx| {
                        this.mode = Mode::ReportedVariant;
                        this.show_record(index, window, cx);
                        this.about = Some(code.clone());
                        cx.notify();
                    })),
            )
        });
        panel.child(div().flex().flex_wrap().gap_1().children(buttons))
    }

    fn compare_reports(&self, index: usize, cx: &mut Context<Self>) -> Div {
        let left = &self.records[index];
        let other = self.investigation.compare;
        let mut buttons = div().flex().flex_wrap().gap_1().child(
            crate::look::segment("vs-today", "My review", other.is_none(), cx).on_click(cx.listener(
                |this, _, _, cx| {
                    this.investigation.compare = None;
                    cx.notify();
                },
            )),
        );
        for (i, record) in self.records.iter().enumerate().filter(|(i, _)| *i != index) {
            buttons = buttons.child(
                crate::look::segment(
                    format!("against-{i}"),
                    format!("{} · {}", record.label, record.year),
                    other == Some(i),
                    cx,
                )
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.investigation.compare = Some(i);
                    cx.notify();
                })),
            );
        }
        let mut panel = page_part("Compare with", cx).child(buttons);
        let condition = match other {
            Some(i) => {
                let right = &self.records[i];
                right.condition.as_ref()
            }
            None => self.variant.condition.as_ref(),
        };
        match Condition::compare(left.condition.as_ref(), condition) {
            ConditionMatch::Different => {
                return panel.child(notice(
                    "Different conditions · comparison withheld",
                    warning_fill(),
                    warning_ink(),
                ));
            }
            ConditionMatch::Unknown => {
                panel = panel.child(notice("Check that the conditions match", warning_fill(), warning_ink()))
            }
            ConditionMatch::Same => {}
        }
        panel.child(self.comparison_rows(index, other, cx))
    }
}
