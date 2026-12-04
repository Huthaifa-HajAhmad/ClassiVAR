use super::*;
use crate::settings::{Density, InterfaceFont, NumberFont, PanelWidth, Picture, TextSize};
use gpui_kit::component::ThemeMode;

impl SettingsWindow {
    pub(super) fn appearance(&self, cx: &mut Context<Self>) -> Div {
        let p = settings::current(cx);
        let theme = self.choices(
            "theme",
            &[ThemeMode::Light, ThemeMode::Dark],
            p.theme,
            |v| if v == ThemeMode::Dark { "Dark" } else { "Light" },
            |p, v| p.theme = v,
            cx,
        );
        let font = self.choices(
            "interface-font",
            InterfaceFont::ALL,
            p.interface_font,
            InterfaceFont::label,
            |p, v| p.interface_font = v,
            cx,
        );
        let number = self.choices(
            "number-font",
            NumberFont::ALL,
            p.number_font,
            NumberFont::label,
            |p, v| p.number_font = v,
            cx,
        );
        let size = self.choices("text-size", TextSize::ALL, p.text_size, TextSize::label, |p, v| p.text_size = v, cx);
        div()
            .flex()
            .flex_col()
            .child(heading("Appearance", "Adjust how words and numbers look.", cx))
            .child(row("Theme", "A light or dark workspace.", theme, cx))
            .child(row("Interface font", "For reading and controls.", font, cx))
            .child(row("Numbers and codes", "Original keeps JetBrains Mono on the dial.", number, cx))
            .child(row("Text size", "Larger text also increases line spacing.", size, cx))
            .child(self.preview(cx))
    }

    pub(super) fn layout(&self, cx: &mut Context<Self>) -> Div {
        let p = settings::current(cx);
        let density = self.choices("density", Density::ALL, p.density, Density::label, |p, v| p.density = v, cx);
        let width = self.choices(
            "panel-width",
            PanelWidth::ALL,
            p.panel_width,
            PanelWidth::label,
            |p, v| p.panel_width = v,
            cx,
        );
        let picture = self.choices("chart", &Picture::ALL, p.picture, Picture::name, |p, v| p.picture = v, cx);
        div()
            .flex()
            .flex_col()
            .child(heading("Layout", "Give your work the room it needs.", cx))
            .child(row("Spacing", "Space around groups and evidence rows.", density, cx))
            .child(row("Evidence panel", "The result keeps room alongside your evidence.", width, cx))
            .child(row("Default chart", "Every picture explains the same evidence.", picture, cx))
            .child(self.preview(cx))
    }

    fn choices<T: Copy + PartialEq + 'static>(
        &self,
        id: &'static str,
        values: &'static [T],
        selected: T,
        label: fn(T) -> &'static str,
        change: fn(&mut Preferences, T),
        cx: &mut Context<Self>,
    ) -> Div {
        let buttons: Vec<_> = values
            .iter()
            .copied()
            .enumerate()
            .map(|(i, value)| {
                let selector = format!("settings-{id}-{i}");
                let button = crate::look::segment(selector.clone(), label(value), value == selected, cx)
                    .accessibility_label(format!("{id}: {}", label(value)))
                    .on_click(cx.listener(move |_, _, window, cx| {
                        let mut next = settings::current(cx);
                        change(&mut next, value);
                        settings::update(next, window, cx);
                    }));
                div().debug_selector(move || selector).child(button)
            })
            .collect();
        crate::look::segmented(buttons, cx).flex_wrap()
    }

    fn preview(&self, cx: &App) -> Div {
        let p = settings::current(cx);
        div()
            .mt_6()
            .p(px(20. * p.density.scale()))
            .rounded(px(crate::look::CARD_RADIUS))
            .bg(cx.theme().muted)
            .flex()
            .flex_col()
            .gap(px(8. * p.density.scale()))
            .child(crate::look::eyebrow("Preview", cx))
            .child(div().text_lg().font_weight(FontWeight::SEMIBOLD).child("Review the evidence"))
            .child(div().text_sm().child("Each criterion remains your decision."))
            .child(
                div()
                    .font_family(cx.theme().mono_font_family.clone())
                    .text_sm()
                    .child("PVS1   PM2   PP3     +1  +2  +4"),
            )
            .child(
                div()
                    .text_xs()
                    .text_color(cx.theme().muted_foreground)
                    .child("Appearance changes do not change evidence or classifications."),
            )
    }
}

fn row(title: &str, description: &str, control: Div, cx: &App) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_3()
        .py_4()
        .border_b_1()
        .border_color(cx.theme().border)
        .child(
            div()
                .flex()
                .flex_col()
                .gap_1()
                .child(div().text_sm().font_weight(FontWeight::SEMIBOLD).child(title.to_string()))
                .child(div().text_sm().text_color(cx.theme().muted_foreground).child(description.to_string())),
        )
        .child(div().flex().child(control))
}
