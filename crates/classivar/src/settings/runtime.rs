//! Shared preferences for every open window. Cases never contain these values.
use super::{Preferences, read_file, settings_file};
use gpui_kit::component::Theme;
use gpui_kit::*;

#[derive(Default)]
pub struct Appearance {
    pub preferences: Preferences,
    pub save_error: Option<String>,
    pub storage: Option<std::path::PathBuf>,
}
impl Global for Appearance {}

pub fn initialize(cx: &mut App) {
    if !cx.has_global::<Appearance>() {
        cx.set_global(Appearance {
            preferences: Preferences::parse(&read_file()),
            save_error: None,
            storage: settings_file(),
        });
    }
}

pub fn current(cx: &App) -> Preferences {
    cx.try_global::<Appearance>().map(|state| state.preferences).unwrap_or_default()
}

pub fn apply(cx: &mut App) {
    let settings = current(cx);
    Theme::update(cx, |theme| {
        theme.font_family = settings.interface_font.family().into();
        theme.mono_font_family = settings.number_font.family().into();
        theme.font_size = px(16. * settings.text_size.scale());
        theme.mono_font_size = px(13. * settings.text_size.scale());
    });
    cx.refresh_windows();
}

pub fn update(settings: Preferences, window: &mut Window, cx: &mut App) {
    initialize(cx);
    let saved = persist(settings, cx.global::<Appearance>().storage.as_deref());
    cx.update_global::<Appearance, _>(|state, _| {
        state.preferences = settings;
        state.save_error = saved
            .err()
            .map(|error| format!("Preferences could not be saved: {error}. Your choices apply for this session."));
    });
    Theme::change(settings.theme, Some(window), cx);
    apply(cx);
}

fn persist(settings: Preferences, path: Option<&std::path::Path>) -> Result<(), String> {
    let path = path.ok_or("No configuration folder is available")?;
    let folder = path.parent().ok_or("The preference file has no folder")?;
    let previous = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(error) => return Err(error.to_string()),
    };
    std::fs::create_dir_all(folder).map_err(|error| error.to_string())?;
    std::fs::write(path, settings.to_text(&previous)).map_err(|error| error.to_string())
}

/// Chart buttons have no window argument; updating them does not change the theme.
pub fn set_picture(settings: Preferences, cx: &mut App) {
    initialize(cx);
    let saved = persist(settings, cx.global::<Appearance>().storage.as_deref());
    cx.update_global::<Appearance, _>(|state, _| {
        state.preferences = settings;
        state.save_error = saved.err().map(|error| format!("Preferences could not be saved: {error}"));
    });
    cx.refresh_windows();
}

#[cfg(test)]
mod tests {
    use super::{Preferences, persist};
    use crate::settings::{Picture, TextSize};

    #[test]
    fn saving_and_reopening_keeps_preferences_and_unrelated_keys() {
        let folder = std::env::temp_dir().join(format!("classivar-settings-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let path = folder.join("round-trip.txt");
        std::fs::write(&path, "future=kept\ntheme=dark\n").unwrap();
        let preferences = Preferences { text_size: TextSize::Larger, picture: Picture::Track, ..Default::default() };
        persist(preferences, Some(&path)).unwrap();
        let saved = std::fs::read_to_string(&path).unwrap();
        assert_eq!(Preferences::parse(&saved), preferences);
        assert!(saved.contains("future=kept"));
        std::fs::remove_file(path).unwrap();
        std::fs::remove_dir(folder).unwrap();
    }

    #[test]
    fn an_unwritable_location_reports_failure_instead_of_success() {
        assert!(persist(Preferences::default(), Some(&std::env::temp_dir())).is_err());
        assert!(persist(Preferences::default(), None).is_err());
    }

    #[test]
    fn a_path_without_a_folder_reports_failure_instead_of_panicking() {
        let path = std::path::Path::new("");
        assert!(path.parent().is_none(), "the test path has no parent");
        assert!(persist(Preferences::default(), Some(path)).is_err());
    }
}
