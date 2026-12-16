//! The first review starts with a case. Reading guidance never counts evidence.
use super::keys::press;
use super::window::{draw, open};
use gpui::{TestAppContext, VisualTestContext, px, size};
use gpui_kit::component::ThemeMode;

pub(super) fn click(cx: &mut VisualTestContext, name: &'static str) {
    draw(cx);
    let rect = cx.debug_bounds(name).unwrap_or_else(|| panic!("Missing {name}"));
    cx.simulate_click(rect.center(), Default::default());
    draw(cx);
}

/// Scroll the open page until `name` is above its footer in a window `height` pixels
/// tall, as a curator scrolls before clicking. A click on a hidden part lands elsewhere.
pub(super) fn reveal(
    view: &gpui::Entity<crate::view::Workbench>,
    cx: &mut VisualTestContext,
    name: &'static str,
    height: f32,
) {
    draw(cx);
    let rect = cx.debug_bounds(name).unwrap_or_else(|| panic!("Missing {name}"));
    // The page's footer (Back and Continue) and the window margin take about 96 px.
    let below = f32::from(rect.bottom()) - (height - 112.);
    if below > 0. {
        view.update_in(cx, |this, _, _| {
            let offset = this.handles.page_scroll.offset();
            this.handles.page_scroll.set_offset(gpui::point(offset.x, offset.y - px(below)));
        });
        draw(cx);
    }
}

#[gpui::test]
fn a_first_review_starts_with_case_details_then_a_question(cx: &mut TestAppContext) {
    for theme in [ThemeMode::Light, ThemeMode::Dark] {
        for (width, height) in [(960., 600.), (1240., 900.)] {
            let (workbench, cx) = open(cx, theme);
            cx.simulate_resize(size(px(width), px(height)));
            click(cx, "welcome-guided");
            assert!(cx.debug_bounds("variant-page").is_some());
            let next = cx.debug_bounds("step-next-variant").expect("the variant page leads to the next step");
            assert!(next.bottom() <= px(height));
            click(cx, "step-criteria");
            let q = cx.debug_bounds("guided-question").expect("question");
            assert!(q.bottom() <= cx.debug_bounds("guided-next").unwrap().top());
            assert!(cx.debug_bounds("criterion-review-BA1").is_some());
            assert!(cx.debug_bounds("criterion-code-BA1").is_none());
            workbench.read_with(cx, |this, _| {
                assert!(this.today.is_empty() && this.review.is_empty());
                assert_eq!(this.guided, Some(0));
            });
        }
    }
}

#[gpui::test]
fn the_guide_is_available_before_a_case_and_returns_to_the_same_step(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Dark);
    click(cx, "classification-guide");
    assert!(cx.debug_bounds("class-key").is_some());
    assert!(cx.debug_bounds("guide-rules-status").is_some());
    press(cx, "escape");
    click(cx, "welcome-guided");
    click(cx, "step-criteria");
    click(cx, "guided-step-variant-type");
    click(cx, "classification-guide");
    assert!(cx.debug_bounds("class-key").is_some());
    click(cx, "guide-return");
    workbench.read_with(cx, |this, _| {
        assert_eq!(this.guided, Some(1));
        assert!(this.today.is_empty() && this.review.is_empty());
    });
}

#[gpui::test]
fn reviewing_a_rule_is_a_separate_choice_from_applying_it(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1240.), px(900.)));
    click(cx, "welcome-guided");
    click(cx, "step-criteria");
    click(cx, "criterion-review-BA1");
    assert!(cx.debug_bounds("about-page-BA1").is_some());
    assert!(cx.debug_bounds("criterion-direction-BA1").is_some());
    workbench.read_with(cx, |this, _| assert!(this.today.is_empty() && this.review.is_empty()));
    click(cx, "about-apply-BA1");
    workbench.read_with(cx, |this, _| assert!(this.today.contains_key("BA1")));
}

#[gpui::test]
fn the_strength_guide_tracks_each_answer_before_apply(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1240.), px(900.)));
    click(cx, "welcome-guided");
    click(cx, "step-criteria");
    click(cx, "guided-step-variant-type");
    click(cx, "criterion-review-PVS1");
    click(cx, "about-apply-PVS1");
    assert!(cx.debug_bounds("guide-current-gene").is_some());
    click(cx, "gene-level-option-PVS1-0");
    assert!(cx.debug_bounds("guide-current-variant").is_some());
    click(cx, "guide-option-PVS1-0");
    assert!(cx.debug_bounds("guide-current-decision").is_some());
    workbench.read_with(cx, |this, _| assert!(this.today.is_empty()));
}

#[gpui::test]
fn an_observation_can_be_linked_by_name_without_counting_it(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Dark);
    cx.simulate_resize(size(px(1240.), px(900.)));
    click(cx, "welcome-guided");
    click(cx, "step-criteria");
    click(cx, "step-evidence");
    click(cx, "add-observation");
    click(cx, "observation-link-PVS1");
    workbench.read_with(cx, |this, _| {
        assert!(this.review.observations[0].codes.contains("PVS1"));
        assert!(this.today.is_empty());
    });
    click(cx, "observation-link-PVS1");
    workbench.read_with(cx, |this, _| assert!(this.review.observations[0].codes.is_empty()));
}
