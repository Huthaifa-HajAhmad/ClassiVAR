use super::{Section, SettingsWindow};
use crate::settings::{self, Appearance, Density, Preferences, TextSize};
use classivar_core::RuleSet;
use gpui::{TestAppContext, VisualTestContext};
use gpui_kit::component::{ActiveTheme, ThemeMode};
use gpui_kit::{AppContext, BorrowAppContext, px, size};

fn setup(cx: &mut TestAppContext) {
    cx.update(|cx| {
        gpui_kit::init(cx);
        crate::look::install_fonts(cx);
        crate::theme::install(ThemeMode::Light, cx);
        cx.set_global(Appearance::default());
    });
}

fn draw(cx: &mut VisualTestContext) {
    cx.update(|window, cx| window.draw(cx).clear(cx));
}

#[gpui::test]
fn settings_opens_and_draws_before_appearance_is_initialized(cx: &mut TestAppContext) {
    cx.update(|cx| {
        gpui_kit::init(cx);
        crate::look::install_fonts(cx);
        crate::theme::install(ThemeMode::Light, cx);
        assert!(!cx.has_global::<Appearance>(), "the bare app has no shared appearance yet");
        super::open(RuleSet::builtin().unwrap(), cx).unwrap();
    });
    let handle = cx.windows()[0];
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    draw(vcx);
    vcx.update(|_, cx| assert!(!cx.has_global::<Appearance>(), "drawing Settings must not require it"));
}

#[gpui::test]
fn escape_in_another_window_does_not_close_it(cx: &mut TestAppContext) {
    setup(cx);
    let rules = RuleSet::builtin().unwrap();
    cx.update(|cx| super::open(rules, cx).unwrap());
    let (other, _) = cx
        .update(|cx| {
            gpui_kit::open_window(Default::default(), cx, |window, cx| {
                cx.new(|cx| crate::view::Workbench::new(rules, window, cx))
            })
        })
        .unwrap();
    let settings = cx.windows()[0];
    let count = cx.windows().len();
    let other_cx = VisualTestContext::from_window(other, cx).into_mut();
    draw(other_cx);
    other_cx.simulate_keystrokes("escape");
    other_cx.run_until_parked();
    assert_eq!(other_cx.windows().len(), count, "Escape in the workbench must not close it");
    assert!(other_cx.windows().contains(&settings), "the other Settings window stays open");
}

#[gpui::test]
fn settings_reuses_its_window_and_updates_the_originating_rules(cx: &mut TestAppContext) {
    setup(cx);
    let rules = RuleSet::builtin().unwrap();
    let text = include_str!("../../../../rules/acmg-amp-points.toml").replacen(
        r#"id = "acmg-amp-points""#,
        r#"id = "alternate-rule-context""#,
        1,
    );
    let alternate: &'static RuleSet = Box::leak(Box::new(RuleSet::parse(&text).unwrap()));
    cx.update(|cx| {
        super::open(rules, cx).unwrap();
        super::open(alternate, cx).unwrap();
    });
    assert_eq!(cx.windows().len(), 1);
    let (handle, view) = cx.update(|cx| cx.global::<super::OpenSettings>().0.clone().unwrap());
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    draw(vcx);
    vcx.simulate_keystrokes("tab");
    assert!(vcx.update(|window, cx| window.focused(cx).is_some()));
    view.update_in(vcx, |view, _, _| assert_eq!(view.rules.meta.id, "alternate-rule-context"));
}

#[gpui::test]
fn font_choice_updates_the_app_and_a_save_failure_keeps_the_choice(cx: &mut TestAppContext) {
    setup(cx);
    cx.update(|cx| super::open(RuleSet::builtin().unwrap(), cx).unwrap());
    let handle = cx.windows()[0];
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    vcx.simulate_resize(size(px(960.), px(900.)));
    draw(vcx);
    let bounds = vcx.debug_bounds("settings-interface-font-1").expect("system font choice is visible");
    vcx.simulate_click(bounds.center(), Default::default());
    draw(vcx);
    vcx.update(|_, cx| {
        assert_eq!(settings::current(cx).interface_font, crate::settings::InterfaceFont::System);
        assert_eq!(cx.theme().font_family.as_ref(), ".SystemUIFont");
        assert!(cx.global::<Appearance>().save_error.is_some(), "the missing storage folder is reported");
    });
}

#[gpui::test]
fn keyboard_changes_the_theme_and_escape_closes_settings(cx: &mut TestAppContext) {
    setup(cx);
    cx.update(|cx| super::open(RuleSet::builtin().unwrap(), cx).unwrap());
    let handle = cx.windows()[0];
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    draw(vcx);
    for _ in 0..6 {
        vcx.simulate_keystrokes("tab");
        draw(vcx);
    }
    let keystroke = gpui::Keystroke::parse("enter").unwrap();
    vcx.simulate_event(gpui::KeyDownEvent {
        keystroke: keystroke.clone(),
        is_held: false,
        prefer_character_input: false,
    });
    vcx.simulate_event(gpui::KeyUpEvent { keystroke });
    draw(vcx);
    vcx.update(|_, cx| assert_eq!(settings::current(cx).theme, ThemeMode::Dark));
    vcx.simulate_keystrokes("escape");
    vcx.run_until_parked();
    assert!(vcx.windows().is_empty());
}

#[gpui::test]
fn every_settings_page_draws_at_all_text_sizes_and_densities(cx: &mut TestAppContext) {
    setup(cx);
    let rules = RuleSet::builtin().unwrap();
    let (handle, view) = cx
        .update(|cx| {
            gpui_kit::open_window(Default::default(), cx, |window, cx| {
                cx.new(|cx| SettingsWindow::new(rules, window, cx))
            })
        })
        .unwrap();
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    for mode in [ThemeMode::Light, ThemeMode::Dark] {
        for text_size in TextSize::ALL {
            for density in Density::ALL {
                vcx.update(|_, cx| {
                    gpui_kit::component::Theme::change(mode, None, cx);
                    cx.update_global::<Appearance, _>(|state, _| {
                        state.preferences =
                            Preferences { theme: mode, text_size: *text_size, density: *density, ..Default::default() }
                    });
                    settings::apply(cx);
                    assert_eq!(cx.theme().font_size, px(16. * text_size.scale()));
                });
                for dimensions in [(1240., 900.), (960., 600.)] {
                    vcx.simulate_resize(size(px(dimensions.0), px(dimensions.1)));
                    for section in Section::ALL {
                        view.update_in(vcx, |view, _, _| view.section = section);
                        draw(vcx);
                    }
                }
            }
        }
    }
}
