//! One settings window, shared by all workbenches.
use crate::settings::{self, Appearance, Preferences};
use classivar_core::RuleSet;
use gpui_kit::component::{ActiveTheme, Sizable, TitleBar, button::Button};
use gpui_kit::*;

mod appearance;
mod information;
mod licenses;
#[cfg(test)]
mod tests;

#[derive(Default)]
struct OpenSettings(Option<(AnyWindowHandle, Entity<SettingsWindow>)>);
impl Global for OpenSettings {}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Section {
    Appearance,
    Layout,
    Recovery,
    Help,
    About,
}
impl Section {
    const ALL: [Self; 5] = [Self::Appearance, Self::Layout, Self::Recovery, Self::Help, Self::About];
    fn label(self) -> &'static str {
        match self {
            Self::Appearance => "Appearance",
            Self::Layout => "Layout",
            Self::Recovery => "Recovery",
            Self::Help => "Help",
            Self::About => "About",
        }
    }
}

pub(crate) struct SettingsWindow {
    section: Section,
    notice_error: Option<String>,
    rules: &'static RuleSet,
    focus: FocusHandle,
    _subscriptions: Vec<Subscription>,
}

pub(crate) fn open(rules: &'static RuleSet, cx: &mut App) -> Result<(), String> {
    if let Some((handle, view)) = cx.try_global::<OpenSettings>().and_then(|open| open.0.clone())
        && handle
            .update(cx, |_, window, cx| {
                view.update(cx, |view, cx| {
                    view.rules = rules;
                    cx.notify();
                });
                window.activate_window();
            })
            .is_ok()
    {
        return Ok(());
    }
    let bounds = Bounds::centered(None, size(px(920.), px(760.)), cx);
    let options = WindowOptions {
        window_bounds: Some(WindowBounds::Windowed(bounds)),
        window_min_size: Some(size(px(760.), px(560.))),
        ..TitleBar::window_options()
    };
    let opened = open_window(options, cx, |window, cx| cx.new(|cx| SettingsWindow::new(rules, window, cx)))
        .map_err(|error| format!("Settings could not open: {error}"))?;
    cx.set_global(OpenSettings(Some(opened)));
    Ok(())
}

impl SettingsWindow {
    pub(crate) fn new(rules: &'static RuleSet, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let focus = cx.focus_handle();
        window.focus(&focus, cx);
        let owner = window.window_handle();
        let subscriptions = vec![
            cx.observe_global::<Appearance>(|_, cx| cx.notify()),
            cx.observe_keystrokes(move |_, event, window, _| {
                if window.window_handle() == owner && event.keystroke.key == "escape" {
                    window.remove_window();
                }
            }),
        ];
        Self { section: Section::Appearance, notice_error: None, rules, focus, _subscriptions: subscriptions }
    }

    fn navigation(&self, cx: &mut Context<Self>) -> Div {
        div().w(px(156.)).flex_none().flex().flex_col().gap_2().p_3().children(Section::ALL.map(|section| {
            let tab = crate::look::tab(format!("settings-tab-{}", section.label()), section == self.section, cx)
                .label(section.label())
                .w_full()
                .h_auto()
                .py_2()
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.section = section;
                    cx.notify();
                }));
            div().debug_selector(move || format!("settings-section-{}", section.label())).child(tab)
        }))
    }

    fn footer(&self, cx: &mut Context<Self>) -> Option<Div> {
        let section = self.section;
        let label = match section {
            Section::Appearance => "Reset appearance",
            Section::Layout => "Reset layout",
            Section::Recovery | Section::Help | Section::About => return None,
        };
        let reset = Button::new("settings-reset").label(label).small().outline().on_click(cx.listener(
            move |_, _, window, cx| {
                let p = settings::current(cx);
                let next = match section {
                    Section::Appearance => Preferences {
                        density: p.density,
                        panel_width: p.panel_width,
                        picture: p.picture,
                        recovery: p.recovery,
                        ..Default::default()
                    },
                    Section::Layout => Preferences {
                        theme: p.theme,
                        interface_font: p.interface_font,
                        number_font: p.number_font,
                        text_size: p.text_size,
                        recovery: p.recovery,
                        ..Default::default()
                    },
                    _ => return,
                };
                settings::update(next, window, cx);
            },
        ));
        Some(
            div()
                .flex()
                .justify_end()
                .px_6()
                .py_3()
                .border_t_1()
                .border_color(cx.theme().border)
                .child(div().debug_selector(|| "settings-reset".into()).child(reset)),
        )
    }
}

impl Render for SettingsWindow {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let content = match self.section {
            Section::Appearance => self.appearance(cx),
            Section::Layout => self.layout(cx),
            Section::Recovery => self.recovery(cx),
            Section::Help => self.help(cx),
            Section::About => self.about(cx),
        };
        let error = self
            .notice_error
            .clone()
            .or_else(|| cx.try_global::<Appearance>().and_then(|state| state.save_error.clone()));
        div()
            .size_full()
            .flex()
            .flex_col()
            .track_focus(&self.focus)
            .font_family(cx.theme().font_family.clone())
            .bg(cx.theme().background)
            .text_color(cx.theme().foreground)
            .child(TitleBar::new().child(div().text_sm().child("ClassiVAR Settings")))
            .children(error.map(|message| {
                div()
                    .p_3()
                    .bg(crate::design::warning_fill())
                    .text_color(crate::design::warning_ink())
                    .text_sm()
                    .child(message)
            }))
            .child(
                div().flex().flex_1().min_h_0().child(self.navigation(cx)).child(
                    div()
                        .id(SharedString::from(format!("settings-content-{}", self.section.label())))
                        .flex_1()
                        .min_w_0()
                        .overflow_y_scroll()
                        .bg(cx.theme().popover)
                        .border_l_1()
                        .border_color(cx.theme().border)
                        .p_6()
                        .child(content),
                ),
            )
            .children(self.footer(cx))
    }
}
