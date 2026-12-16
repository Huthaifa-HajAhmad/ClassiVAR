//! The ClassiVAR look: type roles, surfaces and the few custom controls that
//! carry the design. Colours that *mean* something stay in `design.rs`; the
//! chrome colours come from the theme (`assets/classivar-theme.json`).
//!
//! Type roles (pixels at 100% text): display 34 (the class), title 24 (a page's
//! question), heading 17, body 15, label 13, caption 12. Numbers, codes and ids use
//! the monospaced face (`figure`, `code`) so they line up; words never do.
//! The rules for all of this are in `docs/design/DESIGN.md`.
//!
//! Space follows a 4 px grid (`space`). Surfaces, from back to front: the canvas,
//! a panel (`panel`), and inside a panel an outlined card (`card`) or a sunken
//! area (`sunken`). Corners: 14 for panels, 10 for cards, 8 for controls, 6 for chips.
//!
//! Buttons have three levels: `primary_button` for the one next step on a page,
//! `secondary_button` for other actions on the page, `quiet_button` for Back,
//! Defer, Clear and other small moves.

use std::borrow::Cow;

use gpui_kit::component::{
    ActiveTheme, Selectable, Sizable,
    button::{Button, ButtonCustomVariant, ButtonVariants},
};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::*;

#[cfg(test)]
pub const SANS: &str = "Source Sans 3";
#[cfg(test)]
pub const MONO: &str = "IBM Plex Mono";

/// The smallest text on screen, in pixels. Smaller text is hard to read on a dense or
/// high-resolution display, so labels, counts and codes never go below it.
pub const SMALL_TEXT: f32 = 11.;

/// Corner radii, in pixels.
pub const PANEL_RADIUS: f32 = 14.;
pub const CARD_RADIUS: f32 = 10.;

/// Make the built-in fonts available. A failure only means the system font is used instead.
pub fn install_fonts(cx: &mut App) {
    let fonts: Vec<Cow<'static, [u8]>> = vec![
        Cow::Borrowed(include_bytes!("../assets/fonts/SourceSans3-Regular.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/SourceSans3-Semibold.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/SourceSans3-Bold.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/IBMPlexMono-Regular.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/IBMPlexMono-SemiBold.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/IBMPlexMono-Bold.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/JetBrainsMono-Regular.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/JetBrainsMono-SemiBold.ttf")),
        Cow::Borrowed(include_bytes!("../assets/fonts/JetBrainsMono-Bold.ttf")),
    ];
    if let Err(error) = cx.text_system().add_fonts(fonts) {
        eprintln!("ClassiVAR: the built-in fonts could not be loaded ({error}); using the system font.");
    }
}

/// A soft, two-layer shadow that lifts a panel off the canvas. Shadows carry no
/// meaning, so they are plain black at low opacity, a little stronger in the dark theme.
pub fn elevation(dark: bool) -> Vec<BoxShadow> {
    let (near, far) = if dark { (0.5, 0.45) } else { (0.06, 0.10) };
    vec![
        BoxShadow {
            color: hsla(0., 0., 0., near),
            offset: point(px(0.), px(1.)),
            blur_radius: px(2.),
            spread_radius: px(0.),
            inset: false,
        },
        BoxShadow {
            color: hsla(0., 0., 0., far),
            offset: point(px(0.), px(12.)),
            blur_radius: px(32.),
            spread_radius: px(-12.),
            inset: false,
        },
    ]
}

/// A small lift for a selected segment or a raised chip.
pub fn lift(dark: bool) -> Vec<BoxShadow> {
    let alpha = if dark { 0.55 } else { 0.12 };
    vec![BoxShadow {
        color: hsla(0., 0., 0., alpha),
        offset: point(px(0.), px(1.)),
        blur_radius: px(3.),
        spread_radius: px(0.),
        inset: false,
    }]
}

/// A floating panel: the surface colour, a hairline edge and the soft shadow.
pub fn panel(cx: &App) -> Div {
    let theme = cx.theme();
    div()
        .bg(theme.popover)
        .text_color(theme.popover_foreground)
        .rounded(px(PANEL_RADIUS))
        .border_1()
        .border_color(theme.border)
        .shadow(elevation(theme.is_dark()))
}

/// How strong an emphasis edge is, as a share of the text colour. A full-strength
/// line reads as a bright white stroke in the dark theme; this keeps the outline
/// clear (it is a shape cue, not only a colour) without shouting.
pub const EDGE_STRENGTH: f32 = 0.55;

/// The faint edge on a dial slice under the pointer. It stays lighter than `EDGE_STRENGTH`,
/// so a slice that is only hovered never looks as marked as one that is chosen.
pub const HOVER_STRENGTH: f32 = 0.3;

/// The line around the one thing in a group that is marked: the class shown,
/// the picture chosen, a history cell that changed.
pub fn edge(cx: &App) -> Hsla {
    cx.theme().foreground.opacity(EDGE_STRENGTH)
}

/// A card inside a panel: the panel's own colour with a hairline edge, so it stands
/// apart from grey chips, tracks and text boxes.
pub fn card(cx: &App) -> Div {
    div()
        .bg(cx.theme().popover)
        .border_1()
        .border_color(cx.theme().border)
        .rounded(px(CARD_RADIUS))
        .p(px(space::L * crate::settings::current(cx).density.scale()))
}

/// A sunken area inside a panel, for read-only facts (what a source returned, what the
/// gene sources say). It sits below the panel, so it never looks like a button.
pub fn sunken(cx: &App) -> Div {
    div()
        .bg(cx.theme().secondary)
        .rounded(px(CARD_RADIUS))
        .p(px(space::L * crate::settings::current(cx).density.scale()))
}

/// The spacing steps, in pixels (`gap_2` is S, `gap_3` is M). Use these, not a new number.
#[allow(dead_code, reason = "the whole scale is named, even steps no code uses yet")]
pub mod space {
    pub const XS: f32 = 4.;
    pub const S: f32 = 8.;
    pub const M: f32 = 12.;
    pub const L: f32 = 16.;
    pub const XL: f32 = 24.;
    pub const XXL: f32 = 32.;
}

/// A small label above a value: semibold interface text in the quiet text colour.
pub fn eyebrow(text: impl AsRef<str>, cx: &App) -> Div {
    div()
        .font_family(cx.theme().font_family.clone())
        .text_size(rems((13.) / 16.))
        .line_height(rems((18.) / 16.))
        .font_weight(FontWeight::SEMIBOLD)
        .text_color(cx.theme().muted_foreground)
        .child(text.as_ref().to_string())
}

/// One titled group of the editor's form, for example "Variant" or "Gene": a small
/// label over its rows. `first` leaves out the hairline above, which separates groups.
pub fn form_section(label: &str, first: bool, cx: &App) -> Div {
    div()
        .flex()
        .flex_col()
        .gap(px(12. * crate::settings::current(cx).density.scale()))
        .when(!first, |d| d.pt_5().border_t_1().border_color(cx.theme().border))
        .child(eyebrow(label, cx))
}

/// The head of a section: its title alone, for example "What it is made of". The
/// title says enough, so there is no small label above it.
pub fn section_head(title: &str) -> Div {
    heading().child(title.to_string())
}

/// A page's title: the question it asks ("Which variant are you reviewing?").
pub fn title() -> Div {
    div().text_size(rems(24. / 16.)).line_height(rems(30. / 16.)).font_weight(FontWeight::SEMIBOLD).whitespace_normal()
}

/// The title of a section inside a page.
pub fn heading() -> Div {
    div().text_size(rems(17. / 16.)).line_height(rems(24. / 16.)).font_weight(FontWeight::SEMIBOLD)
}

/// Body text, meant to be read.
pub fn body() -> Div {
    div().text_size(rems(15. / 16.)).line_height(rems(22. / 16.)).whitespace_normal()
}

/// Small quiet text: where a value came from, a date, a count.
pub fn caption(cx: &App) -> Div {
    div().text_size(rems(12. / 16.)).line_height(rems(1.)).text_color(cx.theme().muted_foreground).whitespace_normal()
}

/// A code or an identifier in running text: monospaced, 12 px, on the chip fill.
pub fn code(text: impl Into<SharedString>, cx: &App) -> Div {
    figure(12., cx).px(px(6.)).py(px(1.)).rounded(px(6.)).bg(cx.theme().muted).child(text.into())
}

/// The one next step on a page ("Continue to Evidence"). A page has at most one.
pub fn primary_button(id: impl Into<SharedString>, label: impl Into<SharedString>) -> Button {
    let id: SharedString = id.into();
    Button::new(id).label(label).primary().rounded(px(8.))
}

/// Any other action on a page: a hairline edge on the panel colour.
pub fn secondary_button(id: impl Into<SharedString>, label: impl Into<SharedString>, cx: &App) -> Button {
    let theme = cx.theme();
    let style = ButtonCustomVariant::new(cx)
        .color(theme.popover)
        .foreground(theme.foreground)
        .hover(theme.secondary)
        .active(theme.muted);
    let id: SharedString = id.into();
    Button::new(id).label(label).custom(style).border_1().border_color(theme.input).rounded(px(8.))
}

/// A small move that should not draw the eye: Back, Defer, Does not apply, Clear.
pub fn quiet_button(id: impl Into<SharedString>, label: impl Into<SharedString>) -> Button {
    let id: SharedString = id.into();
    Button::new(id).label(label).ghost().rounded(px(8.))
}

/// Monospaced text for numbers and codes. `size` is the pixel size at 100% text;
/// it grows with the text-size setting.
pub fn figure(size: f32, cx: &App) -> Div {
    div()
        .font_family(cx.theme().mono_font_family.clone())
        .text_size(rems((size) / 16.))
        .font_weight(FontWeight::SEMIBOLD)
}

pub fn dial_figure(size: f32, cx: &App) -> Div {
    let font = crate::settings::current(cx).number_font;
    figure(size, cx).when(font == crate::settings::NumberFont::Original, |text| text.font_family(font.dial_family()))
}

pub fn display() -> Div {
    div().text_size(rems((34.) / 16.)).line_height(rems((40.) / 16.)).font_weight(FontWeight::SEMIBOLD)
}

/// One choice of a segmented control. Pass the buttons to `segmented`.
pub fn segment(id: impl Into<SharedString>, label: impl Into<SharedString>, chosen: bool, cx: &App) -> Button {
    let theme = cx.theme();
    // In the dark theme the panel colour is too close to the track, so a lighter fill marks the choice.
    let raised = if theme.is_dark() { theme.accent } else { theme.popover };
    let style = ButtonCustomVariant::new(cx)
        .color(if chosen { raised } else { theme.transparent })
        .foreground(if chosen { theme.foreground } else { theme.muted_foreground })
        .hover(if chosen { raised } else { theme.accent })
        .active(raised);
    let id: SharedString = id.into();
    Button::new(id)
        .label(label)
        .small()
        .custom(style)
        .rounded(px(7.))
        .selected(chosen)
        .toggled(chosen)
        .when(chosen, |button| button.shadow(lift(theme.is_dark())))
}

/// One tab of a set of tabs, for example a kind of evidence in the criteria list. The open
/// tab sits on the quiet card fill; the others are bare until the pointer is over them.
pub fn tab(id: impl Into<SharedString>, open: bool, cx: &App) -> Button {
    let theme = cx.theme();
    let style = ButtonCustomVariant::new(cx)
        .color(if open { theme.muted } else { theme.transparent })
        .foreground(if open { theme.foreground } else { theme.muted_foreground })
        .hover(if open { theme.muted } else { theme.accent })
        .active(theme.muted);
    let id: SharedString = id.into();
    Button::new(id).small().custom(style).h(px(30.)).px_2().rounded(px(7.)).selected(open).toggled(open)
}

/// A row of `segment`s on a recessed track.
pub fn segmented(segments: impl IntoIterator<Item = impl IntoElement>, cx: &App) -> Div {
    div().flex().items_center().gap(px(2.)).p(px(3.)).rounded(px(CARD_RADIUS)).bg(cx.theme().muted).children(segments)
}

/// A quiet rounded label, for example the review status in the top bar.
pub fn pill(cx: &App) -> Div {
    let theme = cx.theme();
    div()
        .flex()
        .items_center()
        .gap_2()
        .px_3()
        .py_1()
        .rounded_full()
        .bg(theme.popover)
        .border_1()
        .border_color(theme.border)
        .font_family(cx.theme().mono_font_family.clone())
        .text_size(rems((11.) / 16.))
        .text_color(theme.muted_foreground)
}
