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
            InterfaceFont::display_name,
            |p, v| p.interface_font = v,
            cx,
        );
        let number = self.choices(
            "number-font",
            NumberFont::ALL,
            p.number_font,
            NumberFont::display_name,
            |p, v| p.number_font = v,
            cx,
        );
        let size = self.choices("text-size", TextSize::ALL, p.text_size, TextSize::label, |p, v| p.text_size = v, cx);
        div()
            .flex()
            .flex_col()
            .child(crate::look::question().child("Appearance"))
            .child(row("Theme", theme, cx))
            .child(row("Interface font", font, cx))
            .child(row("Numbers and codes", number, cx))
            .child(row("Text size", size, cx))
            .child(font_preview(cx))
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
            .child(crate::look::question().child("Layout"))
            .child(row("Spacing", density, cx))
            .child(row("Evidence panel", width, cx))
            .child(row("Chart", picture, cx))
            .child(layout_preview(p, cx))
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
                    .accessibility_label(format!("{}: {}", id.replace('-', " "), label(value)))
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
}

fn font_preview(cx: &App) -> Div {
    div()
        .mt_4()
        .p_4()
        .rounded_lg()
        .bg(cx.theme().muted)
        .flex()
        .flex_col()
        .gap_2()
        .child(
            div().text_base().font_weight(FontWeight::SEMIBOLD).child("How common is the variant in population data?"),
        )
        .child(
            div()
                .flex()
                .flex_wrap()
                .gap_4()
                .child(crate::look::figure(16., cx).child("BA1   BS1   PM2"))
                .child(crate::look::dial_figure(16., cx).child("−2   +1   +4")),
        )
}

/// Show the proportions of the standard desktop window with its history rail closed.
fn layout_preview(p: Preferences, cx: &App) -> Div {
    let share = p.panel_width.review_width(1240., 0., false) / (1240. - 32. - 16.);
    let gap = 12. * p.density.scale();
    let panel = || div().rounded_md().bg(cx.theme().popover).p(px(gap)).flex().flex_col().gap(px(gap));
    let line = || div().h(px(6.)).rounded_full().bg(cx.theme().border);
    let evidence = panel()
        .debug_selector(|| "settings-preview-evidence".into())
        .w(relative(share))
        .child("Evidence")
        .child(line())
        .child(line().w(relative(0.7)));
    let shape = crate::view::chart_sketch(p.picture, cx.theme().is_dark());
    let chart = panel().flex_1().min_w_0().items_center().child(p.picture.name()).child(shape);
    div().mt_4().flex().gap(px(gap)).p(px(gap)).bg(cx.theme().muted).rounded_lg().child(evidence).child(chart)
}

fn row(title: &str, control: Div, cx: &App) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_2()
        .py_3()
        .border_b_1()
        .border_color(cx.theme().border)
        .child(div().text_base().font_weight(FontWeight::SEMIBOLD).child(title.to_string()))
        .child(div().flex().min_w_0().child(control))
}
