//! A small drawing of each picture of the class, for the Settings window.

use std::f32::consts::PI;

use super::*;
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
