use super::*;
use classivar_core::ConditionMatch;

impl Workbench {
    /// Which lab's report to read. Reading does not change whose evidence is edited.
    pub(super) fn report_selector(&self, index: usize, cx: &mut Context<Self>) -> Div {
        let pick: super::super::report_picker::Pick = std::rc::Rc::new(|this, choice, _, _| {
            if let Some(i) = choice {
                this.read_report(i);
            }
        });
        let picker = if self.records.len() >= super::super::report_picker::MENU_FROM {
            (div().flex().debug_selector(|| "investigate-report-menu".into())).child(self.report_menu(
                "investigate-report-menu",
                Some(index),
                false,
                pick,
                cx,
            ))
        } else {
            let segments = self.report_segments("investigate-report", Some(index), false, &pick, cx);
            div()
                .flex()
                .debug_selector(|| "investigate-report-chips".into())
                .child(crate::look::segmented(segments, cx).flex_wrap())
        };
        div().flex().flex_col().gap_2().child(picker)
    }

    pub(super) fn report_details(&self, index: usize, cx: &mut Context<Self>) -> Div {
        let record = &self.records[index];
        let condition = record.condition.as_ref().map_or("Condition unknown", |c| &c.name);
        let mut card = crate::look::card(cx).flex().flex_col().gap_3().child(reading(condition.to_owned())).when_some(
            record.class,
            |d, class| {
                d.child(div().flex().flex_wrap().gap_2().child(class_badge(
                    class,
                    self.rules,
                    "Reported · ",
                    cx.theme().border,
                    cx.theme().is_dark(),
                )))
            },
        );
        if let Some(source) = &record.source {
            card = card.child(self.source_details(index, source, cx));
        }
        let actions = div()
            .flex()
            .flex_wrap()
            .gap_2()
            .child(
                crate::look::secondary_button("record-finding", "Add report observation", cx)
                    .small()
                    .disabled(self.review.observations.len() >= MAX_OBSERVATIONS)
                    .on_click(cx.listener(move |this, _, window, cx| {
                        this.add_observation(Some(index), None, window, cx);
                        cx.notify();
                    })),
            )
            .child(tagged(
                "reconstruct".into(),
                crate::look::secondary_button("reconstruct", "Reconstruct its criteria", cx).small().on_click(
                    cx.listener(move |this, _, window, cx| {
                        this.mode = Mode::ReportedVariant;
                        this.show_record(index, window, cx);
                        this.go_to(Step::Criteria);
                        cx.notify();
                    }),
                ),
            ));
        div().flex().flex_col().gap_4().child(card.child(actions)).child(self.compare_reports(index, cx))
    }

    fn source_details(&self, index: usize, source: &RecordSource, cx: &mut Context<Self>) -> Div {
        let mut links = div().flex().flex_wrap().gap_2();
        for id in &source.pubmed_ids {
            let url = format!("https://pubmed.ncbi.nlm.nih.gov/{id}/");
            links = links.child(
                crate::look::secondary_button(format!("pubmed-{id}"), format!("PubMed {id}"), cx)
                    .small()
                    .on_click(move |_, _, cx| cx.open_url(&url)),
            );
        }
        let date = source.last_evaluated.as_deref().unwrap_or("Date unknown");
        let narrative = if source.narrative.is_empty() {
            "Unavailable in this record".to_owned()
        } else {
            source.narrative.clone()
        };

        div()
            .debug_selector(|| "submission-source".into())
            .flex()
            .flex_col()
            .gap_2()
            .child(reading(format!("{} · {date} · {}", source.accession, source.review_status)))
            .child(self.mentioned_criteria(index, source, cx))
            .when(!source.narrative.is_empty(), |panel| {
                panel.child(
                    div().flex().child(tagged(
                        "capture-narrative".into(),
                        crate::look::secondary_button("capture-narrative", "Capture explanation", cx)
                            .small()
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
                    )),
                )
            })
            .child(page_part("Submitter’s explanation", cx).child(reading(narrative)))
            .child(links)
    }

    fn mentioned_criteria(&self, index: usize, source: &RecordSource, cx: &mut Context<Self>) -> Div {
        let panel = page_part("Criteria mentioned", cx);
        let Some(codes) = source.stated_criteria.as_deref() else {
            // A submission without codes says nothing about which evidence the lab used.
            return panel.child(reading("No criterion codes found in this submission"));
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
                crate::look::secondary_button(format!("mention-{n}"), label, cx)
                    .small()
                    .accessibility_label(format!("Review {token} for this report · {}", criterion.title))
                    .on_click(cx.listener(move |this, _, window, cx| {
                        this.mode = Mode::ReportedVariant;
                        this.show_record(index, window, cx);
                        this.about = Some(code.clone());
                        cx.notify();
                    })),
            )
        });
        panel.child(div().flex().flex_wrap().gap_2().children(buttons))
    }

    fn compare_reports(&self, index: usize, cx: &mut Context<Self>) -> Div {
        let left = &self.records[index];
        let other = self.investigation.compare;
        let mut buttons = vec![crate::look::segment("vs-today", "My review", other.is_none(), cx).on_click(
            cx.listener(|this, _, _, cx| {
                this.investigation.compare = None;
                cx.notify();
            }),
        )];
        for (i, record) in self.records.iter().enumerate().filter(|(i, _)| *i != index) {
            buttons.push(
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
        let mut panel = page_part("Compare with", cx).child(crate::look::segmented(buttons, cx).flex_wrap());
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
