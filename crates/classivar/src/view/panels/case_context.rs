//! A persistent case header and the case details opened from it.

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
                title: crate::look::question().child("Labs timeline").into_any_element(),
                intro: None,
                body,
                footer: None,
            },
            cx,
        )
    }

    /// The case at the top of the review: the variant, then one small labelled chip per
    /// fact the questions depend on, and the buttons that open the details and the timeline.
    pub(super) fn case_context(&self, cx: &mut Context<Self>) -> Div {
        let variant = self.variant_name(cx).unwrap_or_else(|| "No variant named yet".into());
        let details = Button::new("case-details-toggle")
            .icon(Icon::new(IconName::Inspector))
            .label(if self.review_layout.case_open { "Back to review" } else { "Case details" })
            .ghost()
            .small()
            .toggled(self.review_layout.case_open)
            .on_click(cx.listener(|this, _, _, cx| {
                this.toggle_case_details();
                cx.notify();
            }));
        let history = Button::new("case-history-toggle")
            .icon(Icon::new(IconName::Calendar))
            .label("Labs timeline")
            .ghost()
            .small()
            .toggled(self.review_layout.history_open)
            .on_click(cx.listener(|this, _, _, cx| {
                this.review_layout.history_open = !this.review_layout.history_open;
                cx.notify();
            }));
        crate::look::panel(cx)
            .debug_selector(|| "case-context".into())
            .mx_4()
            .mb_3()
            .px_5()
            .py_3()
            .flex()
            .items_center()
            .gap_4()
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .child(crate::look::figure(16., cx).font_weight(FontWeight::SEMIBOLD).child(variant))
                    .child(self.case_facts(cx)),
            )
            .when(self.guided.is_some(), |row| row.child(super::focus::tagged("case-details-toggle".into(), details)))
            .when(self.mode == Mode::ReportedVariant, |row| row.child(history))
    }

    /// Gene, gene link, condition, inheritance and the registry's allele id, each a chip.
    /// A doubtful or undecided gene link uses the warning pair, so it is seen before scoring.
    fn case_facts(&self, cx: &App) -> Div {
        let condition = self.variant.condition.as_ref();
        let name = condition.map_or("Not chosen".to_string(), |c| c.name.clone());
        let mondo = condition.and_then(|c| c.mondo.clone());
        let gene = if self.case_gene.is_empty() { "Not checked".to_string() } else { self.case_gene.clone() };
        let (link, warn) = match self.gene_link {
            GeneDecision::Established => ("Causes the disease", false),
            GeneDecision::NotEstablished => ("Doubtful", true),
            GeneDecision::NotDecided => ("Not decided", true),
        };
        let allele = self.variant.identity.as_ref().and_then(|identity| identity.allele_id.clone());
        div()
            .flex()
            .flex_wrap()
            .items_center()
            .gap_2()
            .child(fact_chip("Gene", gene, None, false, cx))
            .child(fact_chip("Gene link", link.to_string(), None, warn, cx))
            .child(fact_chip("Condition", name, mondo, false, cx))
            .child(fact_chip("Inheritance", self.variant.inheritance().label().to_string(), None, false, cx))
            .children(allele.map(|id| fact_chip("Allele", id, None, false, cx)))
    }

    pub(super) fn case_details_page(&self, width: f32, cx: &mut Context<Self>) -> AnyElement {
        let empty = !self.has_case_entries(cx);
        let back = self.back_button(
            ("case-details-back".into(), "case-details-back".into()),
            if empty { "Back to start" } else { "Back to review" }.into(),
            move |this| {
                this.review_layout.case_open = false;
                if empty {
                    this.set_mode(Mode::NewVariant);
                    this.guided = None;
                    this.welcome = true;
                }
            },
            cx,
        );
        let body = div().child(self.case_panel(cx));
        self.focus_page(
            width,
            super::focus::Page {
                id: "case-details-page".into(),
                back,
                kicker: "Case details".into(),
                title: crate::look::question()
                    .child(if self.mode == Mode::ReportedVariant {
                        "Which variant did the lab report?"
                    } else {
                        "Which variant are you reviewing?"
                    })
                    .into_any_element(),
                intro: None,
                body,
                footer: self.case_actions(cx),
            },
            cx,
        )
    }

    fn case_actions(&self, cx: &mut Context<Self>) -> Option<Div> {
        self.guided.filter(|_| self.editing == Editing::Today).map(|_| {
            let public = self.checked_substitution(cx).is_some();
            let begin = Button::new("begin-evidence")
                .when(public, |b| b.outline())
                .when(!public, |b| b.primary())
                .label("Review criteria")
                .icon(Icon::new(IconName::ChevronRight))
                .on_click(cx.listener(|this, _, _, cx| {
                    this.review_layout.case_open = false;
                    cx.notify();
                }));
            div()
                .when(!public, |row| row.child(self.primer_button(cx)))
                .child(div().flex_1())
                .child(super::focus::tagged("begin-evidence".into(), begin))
                .when(public, |row| row.child(self.find_evidence_button("case-find-evidence", cx)))
        })
    }

    pub(super) fn compact_assessment(&self, result: &Assessment, cx: &mut Context<Self>) -> Div {
        let label = result.class().map_or_else(
            || if result.has_evidence { "Class withheld".into() } else { "No class yet".into() },
            |class| format!("{} · {} points", class.label(), result.total_points),
        );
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
            .child(div().font_weight(FontWeight::SEMIBOLD).child(label))
            .child(super::picture::status_pill(self.rules, cx))
            .child(div().flex_1())
            .child(Button::new("compact-explanation").label("Show explanation").outline().small().on_click(
                cx.listener(|this, _, _, cx| {
                    this.reading = true;
                    cx.notify();
                }),
            ))
    }
}

/// One fact about the case: a quiet label, the value, and an optional identifier in the
/// monospaced face. `warn` draws it in the checked warning pair.
fn fact_chip(label: &str, value: String, id: Option<String>, warn: bool, cx: &App) -> Div {
    let theme = cx.theme();
    let (fill, ink, quiet) = if warn {
        (warning_fill().into(), warning_ink().into(), warning_ink().into())
    } else {
        (theme.muted, theme.foreground, theme.muted_foreground)
    };
    div()
        .flex()
        .items_center()
        .gap_1p5()
        .px_2p5()
        .py(px(3.))
        .rounded(px(6.))
        .bg(fill)
        .text_size(rems((13.) / 16.))
        .line_height(rems((18.) / 16.))
        .child(div().text_color(quiet).child(label.to_string()))
        .child(div().text_color(ink).font_weight(FontWeight::SEMIBOLD).child(value))
        .children(id.map(|id| crate::look::figure(12., cx).text_color(quiet).child(id)))
}
