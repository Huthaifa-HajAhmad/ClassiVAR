use super::*;
use gpui_kit::component::link::Link;

const PROJECT: &str = "https://github.com/Huthaifa-HajAhmad/ClassiVAR";

impl SettingsWindow {
    pub(super) fn help(&self, cx: &App) -> Div {
        div().flex().flex_col().gap_5()
            .child(heading("Help", "Find your way around ClassiVAR.", cx))
            .child(info("Keyboard", "Tab and Shift+Tab move between controls. Enter activates the focused button. Escape closes Settings; in the workbench it returns from a detail page or cancels a pending question.", cx))
            .child(info("Your files", "Cases are saved explicitly with Save. Preferences stay on this computer and are separate from your saved cases. Reset appearance does not clear a case.", cx))
            .child(info("External lookups", "Check gene, variant checks and ClinVar imports contact external services with the gene or variant query needed for that lookup. A failed lookup is shown as a failure.", cx))
            .child(info("Preference file", &settings::settings_file().map(|p| p.display().to_string()).unwrap_or_else(|| "No configuration folder is available.".into()), cx))
            .child(Link::new("settings-issues").child("Report an issue").href(format!("{PROJECT}/issues")))
    }

    pub(super) fn about(&self, cx: &mut Context<Self>) -> Div {
        div().flex().flex_col().gap_5()
            .child(heading("About ClassiVAR", &format!("Version {}", env!("CARGO_PKG_VERSION")), cx))
            .child(info("An explanation of your evidence", env!("CARGO_PKG_DESCRIPTION"), cx))
            .child(info("Rules for the window that opened Settings", &format!("{}\n{}", self.rules.meta.id, crate::view::settings_rules_tag(self.rules)), cx))
            .child(info("Licenses", "ClassiVAR is available under MIT or Apache-2.0. Source Sans 3 and IBM Plex Mono use the SIL Open Font License. JetBrains Mono uses the SIL Open Font License.", cx))
            .child(Button::new("settings-bundled-licenses").label("Open bundled licenses").outline()
                .on_click(cx.listener(|this, _, _, cx| {
                    match super::licenses::bundled_licenses() {
                        Ok(path) => { this.notice_error = None; cx.open_with_system(&path); },
                        Err(message) => this.notice_error = Some(message),
                    }
                    cx.notify();
                })))
            .child(Link::new("settings-project").child("ClassiVAR project").href(PROJECT))
            .child(Link::new("settings-notices").child("Third-party notices").href(format!("{PROJECT}/blob/main/THIRD-PARTY-NOTICES.md")))
    }
}

fn info(title: &str, description: &str, cx: &App) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_2()
        .child(div().text_sm().font_weight(FontWeight::SEMIBOLD).child(title.to_string()))
        .child(
            div()
                .text_sm()
                .line_height(relative(1.5))
                .text_color(cx.theme().muted_foreground)
                .child(description.to_string()),
        )
}
