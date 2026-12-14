//! The opening screen: what the app does, how to start, and how the class is drawn.
use super::*;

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
                .child(crate::look::question().child("How classification works"))
                .child(self.primer_body(cx))
        } else {
            div().w_full().flex().items_start().gap_4().child(self.welcome_intro(cx)).child(self.empty_figure(cx))
        };
        let page = div()
            .w_full()
            .max_w(px(1280.))
            .mx_auto()
            .px_6()
            .pt_2()
            .pb_8()
            .flex()
            .flex_col()
            .gap_4()
            .child(spread)
            .when(!self.review_layout.primer, |page| page.child(self.picture_choices(cx)))
            .child(self.welcome_footer(cx));
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(paper)
            .text_color(ink)
            .child(self.welcome_header(cx))
            .children(self.file_status_banner(self.has_unsaved_changes(cx), cx))
            .child(div().id("welcome-scroll").flex_1().min_h_0().overflow_y_scroll().child(page))
            .into_any_element()
    }

    fn welcome_header(&self, cx: &mut Context<Self>) -> Div {
        div()
            .flex()
            .items_center()
            .gap_2()
            .flex_wrap()
            .px_6()
            .py_2()
            .child(div().flex_1().text_size(rems(1.6)).font_weight(FontWeight::SEMIBOLD).child("ClassiVAR"))
            .when(!self.review_layout.primer, |bar| bar.child(self.primer_button(cx)))
            .child(
                Button::new("welcome-new")
                    .small()
                    .outline()
                    .icon(Icon::new(IconName::Plus))
                    .label("Choose criteria directly")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.set_mode(Mode::NewVariant);
                        cx.notify();
                    })),
            )
            .child(
                Button::new("welcome-open")
                    .small()
                    .outline()
                    .icon(Icon::new(IconName::FolderOpen))
                    .label("Open saved case")
                    .on_click(cx.listener(|this, _, window, cx| this.open_case(window, cx))),
            )
            .child(self.theme_button(cx))
            .child(self.settings_button(cx))
    }

    fn welcome_intro(&self, cx: &mut Context<Self>) -> Div {
        let mut routes = div().flex_1().min_w_0().flex().flex_col().gap_3();
        if self.rules.path.is_some() {
            let start = Button::new("welcome-guided")
                .primary()
                .w_full()
                .label("Start guided review")
                .icon(Icon::new(IconName::ChevronRight))
                .on_click(cx.listener(|this, _, _, cx| {
                    this.start_guided();
                    this.toggle_case_details();
                    cx.notify();
                }));
            routes = routes.child(
                route(
                    "guided-route",
                    "Review a variant",
                    [
                        "Check the variant and genome build",
                        "Collect observations and sources",
                        "Decide which criteria apply",
                    ],
                    cx,
                )
                .child(super::focus::tagged("welcome-guided".into(), start)),
            );
        }
        let report = Button::new("welcome-reported")
            .outline()
            .w_full()
            .label("Find a report")
            .icon(Icon::new(IconName::FileText))
            .on_click(cx.listener(|this, _, _, cx| {
                this.set_mode(Mode::ReportedVariant);
                this.toggle_case_details();
                cx.notify();
            }));
        routes.child(
            route(
                "report-route",
                "Investigate a lab report",
                ["Find the variant in ClinVar", "Compare lab reports and citations", "Review the evidence yourself"],
                cx,
            )
            .child(super::focus::tagged("welcome-reported".into(), report)),
        )
    }
}

fn route(id: &'static str, title: &'static str, steps: [&'static str; 3], cx: &App) -> Div {
    let mut card = crate::look::panel(cx)
        .debug_selector(move || id.into())
        .flex()
        .flex_col()
        .justify_between()
        .gap_2()
        .px_4()
        .py_3()
        .child(crate::look::question().child(title));
    for (i, step) in steps.into_iter().enumerate() {
        card = card.child(
            div()
                .flex()
                .items_center()
                .gap_3()
                .child(
                    crate::look::figure(14., cx).text_color(cx.theme().muted_foreground).child(format!("{:02}", i + 1)),
                )
                .child(step),
        );
    }
    card
}
