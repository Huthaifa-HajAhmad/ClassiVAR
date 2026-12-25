//! The opening screen: the two ways into a case, the five steps every case follows,
//! and the empty instrument that will show the class.
use super::*;

/// What each step does, in the words of the opening screen.
const STEP_LINES: [&str; 5] = [
    "Check it with the ClinGen Allele Registry",
    "Pick it from ClinGen, Gene2Phenotype or PanelApp",
    "Public sources, lab reports and your observations",
    "Guided, one kind of evidence at a time",
    "The class, why, and what would change it",
];

impl Workbench {
    pub(super) fn welcome_screen(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme();
        let (paper, ink) = (theme.background, theme.foreground);
        let spread = if self.review_layout.primer {
            crate::look::panel(cx)
                .p_6()
                .flex()
                .flex_col()
                .gap_4()
                .child(div().flex().child(self.primer_back(cx)))
                .child(crate::look::title().child("How classification works"))
                .child(self.primer_body(cx))
        } else {
            div().w_full().flex().flex_col().gap_4().child(self.welcome_routes(cx)).child(
                div()
                    .w_full()
                    .flex()
                    .items_stretch()
                    .gap_4()
                    .child(journey(cx))
                    .child(div().w(px(440.)).flex_none().flex().child(self.empty_figure(cx))),
            )
        };
        // Centred in a tall window, so the screen has no empty half.
        let page = div()
            .min_h_full()
            .flex()
            .flex_col()
            .justify_center()
            .child(div().w_full().max_w(px(1120.)).mx_auto().px_4().pt_2().pb_8().child(spread));
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(paper)
            .text_color(ink)
            .child(self.welcome_header(cx))
            .children(self.recovery_banner(cx))
            .children(self.file_status_banner(self.has_unsaved_changes(cx), cx))
            .child(div().id("welcome-scroll").flex_1().min_h_0().overflow_y_scroll().child(page))
            .into_any_element()
    }

    fn welcome_header(&self, cx: &mut Context<Self>) -> Div {
        div()
            .flex()
            .items_center()
            .gap_2()
            .px_4()
            .py_2()
            .child(div().flex_1())
            .when(!self.review_layout.primer, |bar| bar.child(self.primer_button(cx)))
            .child(super::picture::status_pill(self.rules, cx))
            .child(
                crate::look::quiet_button("welcome-open", "Open")
                    .small()
                    .icon(Icon::new(IconName::FolderOpen))
                    .accessibility_label("Open saved case")
                    .on_click(cx.listener(|this, _, window, cx| this.open_case(window, cx))),
            )
            .child(self.settings_button(cx))
    }

    /// The two ways into a case, side by side: classify a variant yourself, or start
    /// from a classification a lab already reported.
    fn welcome_routes(&self, cx: &mut Context<Self>) -> Div {
        let guided = self.rules.path.is_some();
        let start = crate::look::primary_button("welcome-guided", "Start")
            .icon(Icon::new(IconName::ChevronRight))
            .accessibility_label("Start guided review")
            .on_click(cx.listener(|this, _, _, cx| {
                this.start_guided();
                this.go_to(Step::Variant);
                cx.notify();
            }));
        let direct = crate::look::quiet_button("welcome-new", "Go straight to the criteria").small().on_click(
            cx.listener(|this, _, _, cx| {
                this.set_mode(Mode::NewVariant);
                this.go_to(Step::Criteria);
                cx.notify();
            }),
        );
        let report = crate::look::secondary_button("welcome-reported", "Find lab reports", cx)
            .icon(Icon::new(IconName::FileText))
            .on_click(cx.listener(|this, _, _, cx| {
                this.set_mode(Mode::ReportedVariant);
                this.go_to(Step::Variant);
                cx.notify();
            }));
        let classify = route(
            "guided-route",
            "New case",
            "Classify a variant",
            "You decide each criterion. ClassiVAR adds the points and shows the class.",
            cx,
        )
        .child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .when(guided, |row| row.child(super::focus::tagged("welcome-guided".into(), start)))
                .child(direct),
        );
        let question = route(
            "report-route",
            "Existing classification",
            "Question a lab's classification",
            "Import the ClinVar reports, read what each lab submitted, and compare it with your review.",
            cx,
        )
        .child(div().flex().child(super::focus::tagged("welcome-reported".into(), report)));
        div().flex().gap_4().child(classify).child(question)
    }
}

fn route(id: &'static str, label: &'static str, title: &'static str, body: &'static str, cx: &App) -> Div {
    crate::look::panel(cx)
        .debug_selector(move || id.into())
        .flex_1()
        .min_w_0()
        .p_6()
        .flex()
        .flex_col()
        .gap_3()
        .child(crate::look::eyebrow(label, cx))
        .child(crate::look::title().child(title))
        .child(crate::look::body().text_color(cx.theme().muted_foreground).child(body))
        .child(div().flex_1())
}

/// The five steps every case follows, in the words the step bar uses.
fn journey(cx: &App) -> Div {
    let muted = cx.theme().muted_foreground;
    let mut list = crate::look::panel(cx)
        .debug_selector(|| "welcome-steps".into())
        .flex_1()
        .min_w_0()
        .p_6()
        .flex()
        .flex_col()
        .gap_4()
        .child(crate::look::eyebrow("Every case, in five steps", cx));
    for (step, line) in Step::ALL.into_iter().zip(STEP_LINES) {
        let mark = div()
            .flex_none()
            .size(px(28.))
            .rounded_full()
            .border_1()
            .border_color(cx.theme().input)
            .flex()
            .items_center()
            .justify_center()
            .child(crate::look::figure(12., cx).child(step.number().to_string()));
        list = list.child(
            div().flex().items_center().gap_4().child(mark).child(
                div()
                    .flex_1()
                    .min_w_0()
                    .flex()
                    .flex_col()
                    .child(div().font_weight(FontWeight::SEMIBOLD).child(step.name()))
                    .child(crate::look::caption(cx).text_color(muted).child(line)),
            ),
        );
    }
    list
}
