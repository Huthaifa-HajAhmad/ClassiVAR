use super::{Section, SettingsWindow};
use crate::settings::{self, Appearance, Density, Preferences, RecoveryCopy, TextSize};
use classivar_core::RuleSet;
use gpui::{TestAppContext, VisualTestContext};
use gpui_kit::component::{ActiveTheme, ThemeMode};
use gpui_kit::{AppContext, BorrowAppContext, px, size};

fn setup(cx: &mut TestAppContext) {
    cx.update(|cx| {
        gpui_kit::init(cx);
        crate::look::install_fonts(cx);
        crate::theme::install(ThemeMode::Light, cx).unwrap();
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
        crate::theme::install(ThemeMode::Light, cx).unwrap();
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
    let bounds = vcx.debug_bounds("settings-interface-font-0").expect("Source Sans choice is visible");
    vcx.simulate_click(bounds.center(), Default::default());
    draw(vcx);
    vcx.update(|_, cx| {
        assert_eq!(settings::current(cx).interface_font, crate::settings::InterfaceFont::SourceSans);
        assert_eq!(cx.theme().font_family.as_ref(), "Source Sans 3");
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
    // Five section tabs come first, then Light and Dark.
    for _ in 0..Section::ALL.len() + 2 {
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

#[gpui::test]
fn resetting_one_section_preserves_the_other_and_help_has_no_reset(cx: &mut TestAppContext) {
    setup(cx);
    cx.update(|cx| super::open(RuleSet::builtin().unwrap(), cx).unwrap());
    let (handle, view) = cx.update(|cx| cx.global::<super::OpenSettings>().0.clone().unwrap());
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    vcx.simulate_resize(size(px(920.), px(760.)));
    let custom = Preferences {
        theme: ThemeMode::Dark,
        interface_font: settings::InterfaceFont::SourceSans,
        number_font: settings::NumberFont::Plex,
        text_size: TextSize::Larger,
        picture: settings::Picture::Track,
        density: Density::Compact,
        panel_width: settings::PanelWidth::Wide,
        recovery: RecoveryCopy::On,
    };
    for section in Section::ALL {
        view.update_in(vcx, |view, window, cx| {
            settings::update(custom, window, cx);
            view.section = section;
        });
        draw(vcx);
        let button = vcx.debug_bounds("settings-reset");
        let expected = match section {
            Section::Appearance => Preferences {
                picture: custom.picture,
                density: custom.density,
                panel_width: custom.panel_width,
                recovery: custom.recovery,
                ..Default::default()
            },
            Section::Layout => Preferences {
                theme: custom.theme,
                interface_font: custom.interface_font,
                number_font: custom.number_font,
                text_size: custom.text_size,
                recovery: custom.recovery,
                ..Default::default()
            },
            _ => {
                assert!(button.is_none(), "only Appearance and Layout have a reset");
                continue;
            }
        };
        vcx.simulate_click(button.expect("reset for this section").center(), Default::default());
        draw(vcx);
        vcx.update(|_, cx| assert_eq!(settings::current(cx), expected));
    }
}

#[gpui::test]
fn number_fonts_are_selectable_and_layout_preview_follows_panel_width(cx: &mut TestAppContext) {
    setup(cx);
    cx.update(|cx| super::open(RuleSet::builtin().unwrap(), cx).unwrap());
    let handle = cx.windows()[0];
    let vcx = VisualTestContext::from_window(handle, cx).into_mut();
    vcx.simulate_resize(size(px(920.), px(760.)));
    draw(vcx);
    for (id, font) in [
        ("settings-number-font-1", "IBM Plex Mono"),
        ("settings-number-font-2", "JetBrains Mono"),
        ("settings-number-font-3", if cfg!(windows) { "Consolas" } else { "Menlo" }),
    ] {
        let bounds = vcx.debug_bounds(id).expect("font option");
        vcx.simulate_click(bounds.center(), Default::default());
        draw(vcx);
        // The test platform has no installed system fonts. GPUI substitutes a fallback when drawing.
        vcx.update(|_, cx| {
            assert_eq!(settings::current(cx).number_font.family(), font);
            if settings::current(cx).number_font != settings::NumberFont::System {
                assert_eq!(cx.theme().mono_font_family.as_ref(), font);
            }
        });
    }
    let mut widths = vec![];
    for id in ["settings-section-Layout", "settings-panel-width-0", "settings-panel-width-2"] {
        let bounds = vcx.debug_bounds(id).expect("layout controls");
        vcx.simulate_click(bounds.center(), Default::default());
        draw(vcx);
        widths.push(vcx.debug_bounds("settings-preview-evidence").expect("evidence column").size.width);
    }
    assert!(widths[1] < widths[0] && widths[0] < widths[2]);
}
