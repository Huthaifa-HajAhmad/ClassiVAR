//! The top bar, and the gene part of step 2 (the gene box, its sources and the
//! curator's answer to whether the gene causes the condition).

use super::unsaved::save_button_label;
use super::*;

impl Workbench {
    /// The top bar: "New case" at the left; the rules' status, Rules, Open, Save and
    /// Settings at the right. Light and dark live in Settings.
    pub(super) fn top_bar(&self, unsaved: bool, cx: &mut Context<Self>) -> AnyElement {
        div()
            .flex()
            .items_center()
            .gap_2()
            .px_4()
            .py_2()
            .child(super::focus::tagged(
                "new-case".into(),
                crate::look::quiet_button("new-case", "New case")
                    .small()
                    .icon(Icon::new(IconName::Plus))
                    .accessibility_label("Start a new case")
                    .on_click(cx.listener(|this, _, window, cx| {
                        // Ask only when there is something to lose.
                        if this.has_case_entries(cx) {
                            this.ask(Confirm::ClearCase);
                        } else {
                            this.start_over(window, cx);
                        }
                        cx.notify();
                    })),
            ))
            .child(div().flex_1())
            .child(super::picture::status_pill(self.rules, cx))
            .child(self.file_buttons(unsaved, cx))
            .child(self.settings_button(cx))
            .into_any_element()
    }

    /// Rules, Open and Save: one row of equal-height buttons, each with an icon.
    fn file_buttons(&self, unsaved: bool, cx: &mut Context<Self>) -> Div {
        let muted = cx.theme().muted_foreground;
        div()
            .flex()
            .items_center()
            .gap_1()
            .when(unsaved, |row| row.child(caption(muted).pr_2().child("Changed since saved")))
            .child(
                Button::new("open-rules")
                    .icon(Icon::new(IconName::Settings2))
                    .label("Rules")
                    .accessibility_label("Open a rule file in a new window")
                    .tooltip("Try an expert panel's gene-specific rule file. It opens in a new window; this case is not changed.")
                    .small()
                    .ghost()
                    .on_click(cx.listener(|this, _, window, cx| this.open_rules(window, cx))),
            )
            .child(
                Button::new("open-case")
                    .icon(Icon::new(IconName::FolderOpen))
                    .label("Open")
                    .accessibility_label("Open case…")
                    .small()
                    .ghost()
                    .on_click(cx.listener(|this, _, window, cx| {
                        this.open_case(window, cx);
                    })),
            )
            .child(
                crate::look::secondary_button("save-case", "Save", cx)
                    .icon(Icon::new(IconName::HardDrive))
                    .accessibility_label(save_button_label(unsaved))
                    .small()
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.save_case(cx);
                    })),
            )
    }

    pub(super) fn settings_button(&self, cx: &mut Context<Self>) -> Button {
        Button::new("open-settings").label("Settings").icon(Icon::new(IconName::Settings2)).small().ghost().on_click(
            cx.listener(|this, _, _, cx| {
                if let Err(message) = crate::settings_window::open(this.rules, cx) {
                    this.set_file_status(Status::attention(message), cx);
                }
            }),
        )
    }

    pub(super) fn gene_section(&self, title: &str, cx: &mut Context<Self>) -> Div {
        let lookups_started = !matches!(self.gene.clingen, Lookup::Idle);
        crate::look::form_section(title, false, cx)
            .child(super::records::form_row(
                "Symbol",
                div().w_full().flex().items_center().gap_2().child(self.gene_box(cx)).child(
                    Button::new("gene-check")
                        .icon(Icon::new(IconName::Search))
                        .label("Check")
                        .accessibility_label("Check gene")
                        .outline()
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.check_gene(cx);
                        })),
                ),
                cx,
            ))
            .children(self.gene_error.as_ref().map(|error| notice(error.clone(), warning_fill(), warning_ink())))
            .when(lookups_started, |d| d.child(self.gene_summary(cx)))
            .child(self.gene_decision_buttons(cx))
    }

    /// The curator's own answer to: does this gene cause this disease?
    fn gene_decision_buttons(&self, cx: &mut Context<Self>) -> Div {
        let mut choices = Vec::new();
        for (choice, text) in [
            (GeneDecision::Established, "Yes"),
            (GeneDecision::NotEstablished, "Doubtful"),
            (GeneDecision::NotDecided, "Not decided"),
        ] {
            choices.push(
                crate::look::segment(format!("gene-decision-{text}"), text, self.gene_link == choice, cx).on_click(
                    cx.listener(move |this, _, _, cx| {
                        this.gene_link = choice;
                        cx.notify();
                    }),
                ),
            );
        }
        super::records::form_row("Causes the disease?", crate::look::segmented(choices, cx), cx)
    }

    /// The gene box, with matching symbols in a floating list under it. A typing
    /// aid only: picking a symbol fills the box, and "Check gene" (or Enter) starts the lookups.
    fn gene_box(&self, cx: &mut Context<Self>) -> Div {
        let typed = self.boxes.gene.read(cx).value();
        let matches: Vec<String> = crate::genes::suggestions_for(&typed, 6).into_iter().map(String::from).collect();
        super::suggest::with_suggestions(
            "gene-suggestion",
            Input::new(&self.boxes.gene).aria_label("Gene symbol"),
            matches,
            "For typing only, not a check that the gene is right.",
            &self.boxes.gene,
            cx,
        )
    }
}
