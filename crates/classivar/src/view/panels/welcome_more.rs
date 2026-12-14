//! The lower half of the opening screen: pick how the class is drawn, what the
//! app does and does not do, and the rules it is running.

use std::f32::consts::PI;

use super::*;
use crate::look::eyebrow;
use crate::settings::Picture;

/// A small drawing of each picture, using the class colours in scale order.
pub(crate) fn chart_sketch(picture: Picture, dark: bool) -> AnyElement {
    let fills: Vec<Hsla> = CLASSES.iter().map(|class| class_fill(*class, dark).into()).collect();
    match picture {
        Picture::Dial => canvas(
            |_, _, _| (),
            move |bounds, _, window, _| {
                let (w, h) = (f32::from(bounds.size.width), f32::from(bounds.size.height));
                let centre = point(bounds.origin.x + px(w / 2.), bounds.origin.y + px(h - 2.));
                let (outer, inner) = (h - 4., h - 14.);
                let at = |r: f32, a: f32| point(centre.x + px(r * a.cos()), centre.y - px(r * a.sin()));
                for (i, fill) in fills.iter().enumerate() {
                    let (from, to) = (PI * (1. - i as f32 / 5.) - 0.02, PI * (1. - (i + 1) as f32 / 5.) + 0.02);
                    let mut path = PathBuilder::fill();
                    path.move_to(at(outer, from));
                    path.arc_to(point(px(outer), px(outer)), px(0.), false, true, at(outer, to));
                    path.line_to(at(inner, to));
                    path.arc_to(point(px(inner), px(inner)), px(0.), false, false, at(inner, from));
                    path.close();
                    if let Ok(path) = path.build() {
                        window.paint_path(path, *fill);
                    }
                }
            },
        )
        .w(px(96.))
        .h(px(52.))
        .into_any_element(),
        Picture::Column => div()
            .flex()
            .flex_col_reverse()
            .w(px(30.))
            .h(px(52.))
            .rounded(px(8.))
            .overflow_hidden()
            .children(fills.into_iter().map(|fill| div().flex_1().bg(fill)))
            .into_any_element(),
        Picture::Track => div()
            .flex()
            .w(px(96.))
            .h(px(18.))
            .my(px(17.))
            .rounded(px(5.))
            .overflow_hidden()
            .children(fills.into_iter().map(|fill| div().flex_1().bg(fill)))
            .into_any_element(),
    }
}

impl Workbench {
    /// Three cards, one per picture; the one chosen is marked, and the choice is remembered.
    pub(super) fn picture_choices(&self, cx: &mut Context<Self>) -> Div {
        let mut row = div().flex().flex_wrap().gap_4();
        for picture in Picture::ALL {
            row = row.child(self.picture_card(picture, cx));
        }
        div().flex().flex_col().gap_3().child(eyebrow("View", cx)).child(row)
    }

    /// One picture's card: a small drawing, its name and selected state.
    fn picture_card(&self, picture: Picture, cx: &mut Context<Self>) -> Button {
        let theme = cx.theme();
        let (ink, line, dark) = (theme.foreground, theme.border, theme.is_dark());
        let chosen = self.picture == picture;
        // The chosen card is raised: the panel colour, a firm edge and a small shadow. The
        // others sit back on the quiet fill, and lighten while the pointer is over them.
        let style = ButtonCustomVariant::new(cx)
            .color(if chosen { theme.popover } else { theme.muted })
            .foreground(ink)
            .hover(if chosen { theme.popover } else { theme.accent })
            .active(theme.popover);
        Button::new(SharedString::from(format!("welcome-picture-{}", picture.name().to_lowercase())))
            .custom(style)
            .flex_1()
            .min_w(px(200.))
            .h_auto()
            .p_4()
            .rounded(px(crate::look::CARD_RADIUS))
            .border_1()
            .border_color(if chosen { crate::look::edge(cx) } else { line })
            .when(chosen, |card| card.shadow(crate::look::lift(dark)))
            .accessibility_label(format!("Draw the class as a {}", picture.name().to_lowercase()))
            .selected(chosen)
            .toggled(chosen)
            .child(
                div()
                    .w_full()
                    .flex()
                    .items_center()
                    .gap_4()
                    .child(div().w(px(96.)).flex().justify_center().child(chart_sketch(picture, dark)))
                    .child(
                        div().flex_1().text_base().font_weight(FontWeight::SEMIBOLD).child(picture.name().to_string()),
                    )
                    .when(chosen, |row| {
                        row.child(Icon::new(IconName::CircleCheck).w(px(18.)).h(px(18.)).flex_none().text_color(ink))
                    }),
            )
            .on_click(cx.listener(move |this, _, _, cx| this.choose_picture(picture, cx)))
    }

    /// The rules the app is running, at the foot of the opening screen.
    pub(super) fn welcome_footer(&self, cx: &App) -> Div {
        let muted = cx.theme().muted_foreground;
        div()
            .flex()
            .flex_wrap()
            .items_center()
            .justify_between()
            .gap_3()
            .pt_4()
            .border_t_1()
            .border_color(cx.theme().border)
            .child(super::picture::status_pill(self.rules, cx))
            .child(caption(muted).child("Research only · Germline sequence variants"))
    }
}
