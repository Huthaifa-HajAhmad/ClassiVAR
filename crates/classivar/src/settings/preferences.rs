//! Typed appearance choices, validated only when the preference file is read.
use super::{Picture, parse_theme, value_of, with_value};
use gpui_kit::component::ThemeMode;

macro_rules! choices {
    ($name:ident, $default:ident, $($variant:ident => $label:literal),+ $(,)?) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq)]
        pub enum $name { $($variant),+ }
        impl Default for $name { fn default() -> Self { Self::$default } }
        impl $name {
            pub const ALL: &'static [Self] = &[$(Self::$variant),+];
            pub fn label(self) -> &'static str { match self { $(Self::$variant => $label),+ } }
            fn parse(value: &str) -> Option<Self> {
                Self::ALL.iter().copied().find(|choice| choice.label().eq_ignore_ascii_case(value))
            }
        }
    };
}

choices!(InterfaceFont, System, SourceSans => "Source Sans 3", System => "System font");
choices!(NumberFont, System, Original => "Original fonts", Plex => "IBM Plex Mono", JetBrains => "JetBrains Mono", System => "System font");
choices!(TextSize, Normal, Normal => "100%", Larger => "115%", Largest => "130%");
choices!(Density, Comfortable, Compact => "Compact", Comfortable => "Comfortable", Spacious => "Spacious");
choices!(PanelWidth, Balanced, Narrow => "Narrow", Balanced => "Balanced", Wide => "Wide");

impl InterfaceFont {
    pub fn display_name(self) -> &'static str {
        if cfg!(windows) { self.family() } else { self.label() }
    }

    pub fn family(self) -> &'static str {
        match self {
            Self::SourceSans => "Source Sans 3",
            Self::System if cfg!(windows) => "Segoe UI",
            Self::System => ".SystemUIFont",
        }
    }
}

impl NumberFont {
    pub fn display_name(self) -> &'static str {
        match self {
            Self::Original => "Plex + JetBrains dial",
            other => other.family(),
        }
    }

    pub fn family(self) -> &'static str {
        match self {
            Self::System if cfg!(windows) => "Consolas",
            Self::System => "Menlo",
            Self::Original | Self::Plex => "IBM Plex Mono",
            Self::JetBrains => "JetBrains Mono",
        }
    }
    pub fn dial_family(self) -> &'static str {
        match self {
            Self::Original => "JetBrains Mono",
            other => other.family(),
        }
    }
}

impl TextSize {
    pub fn scale(self) -> f32 {
        match self {
            Self::Normal => 1.,
            Self::Larger => 1.15,
            Self::Largest => 1.3,
        }
    }
}

impl Density {
    pub fn scale(self) -> f32 {
        match self {
            Self::Compact => 0.8,
            Self::Comfortable => 1.,
            Self::Spacious => 1.25,
        }
    }
}

impl PanelWidth {
    pub fn sheet_width(self, window: f32) -> f32 {
        let ratio = match self {
            Self::Narrow => 0.25,
            Self::Balanced => 0.3,
            Self::Wide => 0.36,
        };
        (window * ratio).clamp(340., 560.)
    }

    pub fn review_width(self, window: f32, rail: f32, focused: bool) -> f32 {
        let available = window - 32. - rail;
        let result = if focused { 420. } else { (available * 0.36).clamp(420., 540.) };
        let base = if window < 1100. { available } else { available - result - 16. };
        if window < 1100. || focused {
            return base;
        }
        let adjustment = match self {
            Self::Narrow => -72.,
            Self::Balanced => 0.,
            Self::Wide => 72.,
        };
        // Leave 436 px for the picture, but never let a wide rail push the upper
        // bound below the smallest sheet: `f32::clamp` panics when min > max.
        let upper = (available - 436.).max(340.);
        (base + adjustment).clamp(340., upper)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Preferences {
    pub theme: ThemeMode,
    pub picture: Picture,
    pub interface_font: InterfaceFont,
    pub number_font: NumberFont,
    pub text_size: TextSize,
    pub density: Density,
    pub panel_width: PanelWidth,
}

impl Default for Preferences {
    fn default() -> Self {
        Self::parse("")
    }
}

impl Preferences {
    pub fn parse(text: &str) -> Self {
        Self {
            theme: parse_theme(text).unwrap_or(ThemeMode::Light),
            picture: value_of(text, "picture").and_then(Picture::parse).unwrap_or_default(),
            interface_font: value_of(text, "interface_font").and_then(InterfaceFont::parse).unwrap_or_default(),
            number_font: value_of(text, "number_font").and_then(NumberFont::parse).unwrap_or_default(),
            text_size: value_of(text, "text_size").and_then(TextSize::parse).unwrap_or_default(),
            density: value_of(text, "density").and_then(Density::parse).unwrap_or_default(),
            panel_width: value_of(text, "panel_width").and_then(PanelWidth::parse).unwrap_or_default(),
        }
    }

    pub fn to_text(self, previous: &str) -> String {
        let values = [
            ("theme", self.theme.name()),
            ("picture", self.picture.name()),
            ("interface_font", self.interface_font.label()),
            ("number_font", self.number_font.label()),
            ("text_size", self.text_size.label()),
            ("density", self.density.label()),
            ("panel_width", self.panel_width.label()),
        ];
        values.into_iter().fold(previous.to_string(), |text, (key, value)| with_value(&text, key, value))
    }
}
