//! First actions must be visible before scrolling, including on a laptop.
use super::first_review::click;
use super::window::{draw, open};
use gpui::{TestAppContext, px, size};
use gpui_kit::component::ThemeMode;

#[gpui::test]
fn both_routes_show_their_steps_and_start_above_the_fold(cx: &mut TestAppContext) {
    for theme in [ThemeMode::Light, ThemeMode::Dark] {
        for (width, height) in [(960., 600.), (1240., 900.)] {
            let (_, cx) = open(cx, theme);
            cx.simulate_resize(size(px(width), px(height)));
            draw(cx);
            for id in ["guided-route", "report-route", "welcome-guided", "welcome-reported", "classification-guide"] {
                let rect = cx.debug_bounds(id).unwrap_or_else(|| panic!("missing {id}"));
                assert!(rect.bottom() <= px(height) && rect.right() <= px(width), "{id} outside the window {rect:?}");
            }
            click(cx, "welcome-reported");
            assert!(cx.debug_bounds("case-details-page").is_some());
            assert!(cx.debug_bounds("report-intake").is_some());
        }
    }
}

#[gpui::test]
fn guidance_tracks_a_deferred_question_until_the_first_applied_criterion(cx: &mut TestAppContext) {
    let (view, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1240.), px(900.)));
    click(cx, "welcome-guided");
    assert!(cx.debug_bounds("guide-variant").is_some());
    assert!(cx.debug_bounds("case-find-evidence").is_none());
    click(cx, "begin-evidence");
    assert!(cx.debug_bounds("guide-criteria").is_some());
    click(cx, "guided-defer-BA1");
    assert!(cx.debug_bounds("guide-deferred-1").is_some());
    view.read_with(cx, |this, _| assert!(this.today.is_empty()));
    click(cx, "criterion-review-BA1");
    click(cx, "about-apply-BA1");
    assert!(cx.debug_bounds("guide-criteria").is_none());
    view.read_with(cx, |this, _| assert!(this.today.contains_key("BA1")));
}

#[gpui::test]
fn an_empty_case_can_switch_routes_without_carrying_over_the_previous_mode(cx: &mut TestAppContext) {
    let (view, cx) = open(cx, ThemeMode::Light);
    click(cx, "welcome-guided");
    click(cx, "case-details-back");
    click(cx, "welcome-reported");
    view.read_with(cx, |this, _| assert!(this.guided.is_none()));
    click(cx, "case-details-back");
    click(cx, "welcome-guided");
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value("19-38500636-C-T", window, cx));
    });
    click(cx, "case-details-back");
    assert!(cx.debug_bounds("guided-question").is_some());
    view.read_with(cx, |this, cx| assert_eq!(this.variant_name(cx).as_deref(), Some("19-38500636-C-T")));
}
