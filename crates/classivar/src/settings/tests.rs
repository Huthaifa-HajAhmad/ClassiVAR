use super::{Density, InterfaceFont, NumberFont, PanelWidth, Picture, Preferences, RecoveryCopy, TextSize};
use gpui_kit::component::ThemeMode;

#[test]
fn saved_font_choices_take_priority_over_the_new_defaults() {
    let settings = Preferences::parse("interface_font=Source Sans 3\nnumber_font=Original fonts\n");
    assert_eq!(settings.interface_font.family(), "Source Sans 3");
    assert_eq!(settings.number_font.family(), "IBM Plex Mono");
    assert_eq!(settings.number_font.dial_family(), "JetBrains Mono");
    let saved = Preferences::parse("interface_font=System font\nnumber_font=IBM Plex Mono\n");
    assert_eq!(saved.number_font.family(), "IBM Plex Mono");
}

#[test]
fn older_preferences_keep_their_theme_and_chart_and_gain_readable_defaults() {
    let settings = Preferences::parse("theme=dark\npicture=Track\n");
    assert_eq!(settings.theme, ThemeMode::Dark);
    assert_eq!(settings.picture, Picture::Track);
    assert_eq!(settings.interface_font.family(), if cfg!(windows) { "Segoe UI" } else { ".SystemUIFont" });
    assert_eq!(settings.number_font.family(), if cfg!(windows) { "Consolas" } else { "Menlo" });
    assert_eq!(settings.number_font.dial_family(), settings.number_font.family());
    assert_eq!(settings.text_size, TextSize::Normal);
    assert_eq!(settings.density, Density::Comfortable);
    assert_eq!(settings.panel_width, PanelWidth::Balanced);
    assert_eq!(settings.recovery, RecoveryCopy::Off);
}

#[test]
fn preferences_round_trip_without_losing_unrelated_keys() {
    let settings = Preferences {
        theme: ThemeMode::Dark,
        picture: Picture::Column,
        interface_font: InterfaceFont::System,
        number_font: NumberFont::JetBrains,
        text_size: TextSize::Largest,
        density: Density::Spacious,
        panel_width: PanelWidth::Wide,
        recovery: RecoveryCopy::On,
    };
    let text = settings.to_text("future=value\ntheme=light\ntheme=dark\n");
    assert_eq!(Preferences::parse(&text), settings);
    assert!(text.contains("future=value"));
    assert_eq!(text.matches("theme=").count(), 1);
}

#[test]
fn unknown_preferences_use_defaults() {
    assert_eq!(
        Preferences::parse("theme=sepia\ntext_size=9000\ndensity=unknown\nrecovery_copy=maybe\n"),
        Preferences::default()
    );
}

#[test]
fn panel_presets_keep_space_for_the_result_and_use_full_width_when_narrow() {
    for preset in PanelWidth::ALL {
        assert_eq!(preset.review_width(960., 0., false), 928.);
        assert!(preset.review_width(1240., 252., false) <= 520.);
    }
    assert!(PanelWidth::Wide.review_width(1600., 0., false) > PanelWidth::Narrow.review_width(1600., 0., false));
}

#[test]
fn a_rail_that_leaves_no_room_still_gives_a_finite_sheet_width() {
    for preset in PanelWidth::ALL {
        for window in [0., 320., 640., 960., 1100., 1240., 1920.] {
            for rail in [0., 200., 600., 2000.] {
                for focused in [false, true] {
                    let width = preset.review_width(window, rail, focused);
                    assert!(width.is_finite(), "{preset:?} at {window} px with a {rail} px rail (focused: {focused})");
                }
            }
        }
    }
    // The case that used to make `clamp` panic: 1100 - 32 - 400 = 668 px available,
    // so the old upper bound (668 - 436 = 232) was below the 340 px minimum.
    assert_eq!(PanelWidth::Balanced.review_width(1100., 400., false), 340.);
}

#[test]
fn the_system_font_buttons_name_the_fonts_and_keep_older_preference_keys() {
    let current = Preferences::parse("interface_font=System font\nnumber_font=System font\n");
    assert_eq!(current.interface_font.display_name(), if cfg!(windows) { "Segoe UI" } else { "System font" });
    assert_eq!(current.number_font.display_name(), current.number_font.family());
    for font in NumberFont::ALL {
        let choice = Preferences { number_font: *font, ..current };
        assert_eq!(Preferences::parse(&choice.to_text("")), choice);
    }
}
