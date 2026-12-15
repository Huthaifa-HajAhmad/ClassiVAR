use super::*;
use gpui_kit::component::link::Link;

const PROJECT: &str = "https://github.com/Huthaifa-HajAhmad/ClassiVAR";

impl SettingsWindow {
    pub(super) fn help(&self, cx: &App) -> Div {
        div().flex().flex_col().gap_6()
            .child(crate::look::title().child("Help"))
            .child(info("Review a variant", "Enter the coordinate and select the genome build. Check the variant and condition, then choose Review evidence. Open a criterion to read the rule. Apply counts it. Defer keeps the question open.", cx))
            .child(info("Investigate a report", "Import ClinVar submissions or enter a lab report. Read the explanation and follow its sources. Link your observations to criteria, then compare the lab’s interpretation with your own.", cx))
            .child(info("Keyboard", "Tab and Shift+Tab move between controls. Enter activates a button. Escape closes Settings or returns from a detail page.", cx))
            .child(info("Files and preferences", "Use Save to keep changes to a case. Display settings apply immediately to all windows and stay on this computer.", cx))
            .child(info("External lookups", "Gene and variant checks and ClinVar imports send the gene or variant query to the selected service. Public evidence searches send the checked GRCh38 change. Case notes and lab reports stay on your computer.", cx))
            .child(info("Preference file", &settings::settings_file().map(|p| p.display().to_string()).unwrap_or_else(|| "No configuration folder is available.".into()), cx))
            .child(Link::new("settings-issues").child("Report an issue").href(format!("{PROJECT}/issues")))
    }

    pub(super) fn about(&self, cx: &mut Context<Self>) -> Div {
        div().flex().flex_col().gap_6()
            .child(crate::look::title().child("ClassiVAR"))
            .child(
                div()
                    .flex()
                    .items_baseline()
                    .gap_1()
                    .child(crate::look::body().child("Version"))
                    .child(crate::look::figure(15., cx).child(env!("CARGO_PKG_VERSION"))),
            )
            .child(info("Rules for the window that opened Settings", &format!("{}\n{}", self.rules.meta.id, crate::view::settings_rules_tag(self.rules)), cx))
            .child(info("Licenses", "ClassiVAR is available under MIT or Apache-2.0. Source Sans 3, IBM Plex Mono and JetBrains Mono use the SIL Open Font License.", cx))
            .child(
                crate::look::secondary_button("settings-bundled-licenses", "Open bundled licenses", cx).on_click(
                    cx.listener(|this, _, _, cx| {
                        match super::licenses::bundled_licenses() {
                            Ok(path) => {
                                this.notice_error = None;
                                cx.open_with_system(&path);
                            }
                            Err(message) => this.notice_error = Some(message),
                        }
                        cx.notify();
                    }),
                ),
            )
            .child(Link::new("settings-project").child("ClassiVAR project").href(PROJECT))
            .child(Link::new("settings-notices").child("Third-party notices").href(format!("{PROJECT}/blob/main/THIRD-PARTY-NOTICES.md")))
    }
}

fn info(title: &str, description: &str, cx: &App) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_1()
        .child(crate::look::section_head(title))
        .child(crate::look::body().text_color(cx.theme().muted_foreground).child(description.to_string()))
}
