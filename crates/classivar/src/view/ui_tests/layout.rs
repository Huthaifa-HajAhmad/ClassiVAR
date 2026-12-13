//! Headless window tests for the layout of the criteria tabs and the opening
//! screen's preview.
//!
//! Explicit imports on purpose (see `window.rs`).

use classivar_core::{Category, Class};
use gpui::{Modifiers, TestAppContext, px, size};
use gpui_kit::component::ThemeMode;

use super::window::{draw, open};
use crate::settings::Picture;
use crate::view::Mode;

/// A selector built at run time. The test context only looks up `'static` names, and a test may leak a few bytes.
fn selector(name: String) -> &'static str {
    Box::leak(name.into_boxed_str())
}

#[gpui::test]
fn guided_review_gives_the_question_room_and_keeps_navigation_visible(cx: &mut TestAppContext) {
    for theme in [ThemeMode::Light, ThemeMode::Dark] {
        let (workbench, cx) = open(cx, theme);
        workbench.update_in(cx, |this, _, _| this.start_guided());
        for (width, height) in [(1240., 900.), (960., 600.)] {
            cx.simulate_resize(size(px(width), px(height)));
            workbench.update_in(cx, |this, _, _| this.go_to_step(1));
            draw(cx);
            let editor = cx.debug_bounds("review-editor").expect("the review editor is visible");
            assert!(editor.size.width > px(width * 0.5), "the question gets most of the workspace");
            let next = cx.debug_bounds("guided-next").expect("Next is drawn");
            assert!(next.bottom() <= px(height), "Next stays inside the window");
            assert!(cx.debug_bounds("case-context").is_some(), "case context stays within reach");
            let question = cx.debug_bounds("guided-question").expect("the step's question is drawn");
            assert!(
                question.bottom() <= next.top(),
                "the question is visible above the navigation at {width}x{height}"
            );
            if width < 1100. {
                assert!(cx.debug_bounds("compact-assessment").is_some());
            }
        }
    }
}

/// A page (here the PVS1 strength guide) opened while the list is scrolled down starts at
/// its own top, so its first sentence is never cut; Back returns to the same place in the list.
#[gpui::test]
fn a_page_opens_at_its_top_and_the_list_keeps_its_place(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1240.), px(900.)));
    workbench.update_in(cx, |this, _, _| this.welcome = false);
    draw(cx);
    workbench.update_in(cx, |this, _, _| this.handles.criteria_scroll.set_offset(gpui::point(px(0.), px(-300.))));
    draw(cx);
    let list = workbench.read_with(cx, |this, _| this.handles.criteria_scroll.offset().y);
    assert!(list < px(0.), "the list is scrolled down before the page opens");
    workbench.update_in(cx, |this, _, _| this.open_guide_for_test("PVS1"));
    draw(cx);
    workbench
        .read_with(cx, |this, _| assert_eq!(this.handles.page_scroll.offset().y, px(0.), "the page starts at its top"));
    workbench.update_in(cx, |this, _, _| this.close_pages());
    draw(cx);
    workbench.read_with(cx, |this, _| {
        assert_eq!(this.handles.criteria_scroll.offset().y, list, "Back returns to the list's place")
    });
}

#[gpui::test]
fn the_review_summary_returns_to_deferred_questions(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1240.), px(900.)));
    workbench.update_in(cx, |this, _, _| {
        this.start_guided();
        this.decide("PP3", Some(classivar_core::case::ReviewDecision::Deferred));
    });
    draw(cx);
    let summary = cx.debug_bounds("review-summary-open").expect("summary entry is visible");
    cx.simulate_click(summary.center(), Modifiers::default());
    draw(cx);
    assert!(cx.debug_bounds("review-summary").is_some());
    let deferred = cx.debug_bounds("review-deferred").expect("deferred entry is visible");
    cx.simulate_click(deferred.center(), Modifiers::default());
    draw(cx);
    workbench.read_with(cx, |this, _| {
        assert_eq!(this.guided, Some(2), "the predictor question owns PP3");
        assert!(this.today.is_empty(), "navigation never applies evidence");
    });
}

#[gpui::test]
fn an_applied_criterion_keeps_room_for_its_title_at_narrow_width(cx: &mut TestAppContext) {
    for theme in [ThemeMode::Light, ThemeMode::Dark] {
        let (workbench, cx) = open(cx, theme);
        cx.simulate_resize(size(px(960.), px(600.)));
        workbench.update_in(cx, |this, window, cx| {
            this.load_real_case(window, cx);
            this.set_mode(Mode::ReportedVariant);
            this.category = Some(Category::Population);
        });
        draw(cx);
        let label = cx.debug_bounds("criterion-label-PM2").unwrap();
        assert!(label.size.width >= px(120.), "applied PM2 label width: {:?}", label.size.width);
    }
}

#[gpui::test]
fn record_date_and_remove_button_fit_inside_the_form(cx: &mut TestAppContext) {
    use crate::settings::{self, Appearance, Density, TextSize};
    use gpui_kit::BorrowAppContext;

    for theme in [ThemeMode::Light, ThemeMode::Dark] {
        let (workbench, cx) = open(cx, theme);
        workbench.update_in(cx, |this, window, cx| {
            this.set_mode(Mode::ReportedVariant);
            this.add_record(window, cx);
        });
        for (width, height) in [(960., 600.), (1240., 900.), (1920., 1080.)] {
            cx.simulate_resize(size(px(width), px(height)));
            for (text, density) in [
                (TextSize::Normal, Density::Comfortable),
                (TextSize::Larger, Density::Compact),
                (TextSize::Largest, Density::Spacious),
            ] {
                cx.update(|_, cx| {
                    cx.update_global::<Appearance, _>(|state, _| {
                        state.preferences.text_size = text;
                        state.preferences.density = density;
                    });
                    settings::apply(cx);
                });
                draw(cx);
                let form = cx.debug_bounds("record-detail").expect("the earlier report is open");
                let label = cx.debug_bounds("form-label-Report date").unwrap();
                let year = cx.debug_bounds("record-year").expect("the year can be changed");
                let remove = cx.debug_bounds("record-remove").expect("the record can be removed");
                for bounds in [label, year, remove] {
                    assert_eq!(form.intersect(&bounds), bounds, "at {width}, {text:?}: outside {form:?}");
                }
                for (a, b) in [(label, year), (label, remove), (year, remove)] {
                    assert!(!a.intersects(&b), "at {width}, {text:?}: {a:?} overlaps {b:?}");
                }
                let gene = cx.debug_bounds("form-label-Causes the disease?").unwrap();
                let choices = cx.debug_bounds("form-control-Causes the disease?").unwrap();
                assert!(!gene.intersects(&choices));
                assert!(gene.size.width >= px(112. * text.scale()).floor(), "the longest label needs room at {text:?}");
            }
        }
    }
}

/// The id of a criteria tab, as the sheet draws it.
fn tab(category: Category) -> &'static str {
    selector(format!("criteria-tab-{}", category.label().to_lowercase().replace(' ', "-")))
}

#[gpui::test]
fn the_criteria_show_one_kind_of_evidence_at_a_time(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1920.), px(1080.)));
    workbench.update_in(cx, |this, _, _| this.set_mode(Mode::NewVariant));
    draw(cx);
    assert!(cx.debug_bounds("criterion-PVS1").is_some(), "the first kind of evidence is open at the start");
    assert!(cx.debug_bounds("criterion-PM2").is_none(), "other kinds wait behind their tab");

    let population = cx.debug_bounds(tab(Category::Population)).expect("the Population tab is drawn");
    cx.simulate_click(population.center(), Modifiers::default());
    draw(cx);
    workbench.read_with(cx, |this, _| assert_eq!(this.category, Some(Category::Population)));
    assert!(cx.debug_bounds("criterion-PM2").is_some(), "the Population tab shows its criteria");
    assert!(cx.debug_bounds("criterion-PVS1").is_none(), "and hides the variant-type criteria");
}

#[gpui::test]
fn the_tabs_sit_in_a_row_above_the_criteria_at_every_width(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, _, _| this.set_mode(Mode::NewVariant));
    for width in [1920., 960.] {
        cx.simulate_resize(size(px(width), px(1000.)));
        draw(cx);
        let a = cx.debug_bounds(tab(Category::VariantType)).expect("drawn");
        let b = cx.debug_bounds(tab(Category::Population)).expect("drawn");
        let row = cx.debug_bounds("criterion-PVS1").expect("drawn");
        assert_eq!(a.origin.y, b.origin.y, "the tabs sit side by side at {width} px");
        assert!(row.origin.y > a.origin.y, "and above the criteria");
    }
}

#[gpui::test]
fn the_opening_preview_draws_the_chosen_picture(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1920.), px(1080.)));
    for picture in Picture::ALL {
        workbench.update_in(cx, |this, _, cx| {
            this.picture = picture;
            cx.notify();
        });
        draw(cx);
        let name = picture.name().to_lowercase();
        assert!(cx.debug_bounds(selector(format!("welcome-preview-{name}"))).is_some(), "the preview draws the {name}");
    }
}

#[gpui::test]
fn pointing_at_a_class_on_the_opening_preview_marks_it(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1920.), px(1080.)));
    for picture in Picture::ALL {
        workbench.update_in(cx, |this, _, cx| {
            this.picture = picture;
            this.pointed_zone = None;
            cx.notify();
        });
        draw(cx);
        let likely = cx.debug_bounds("welcome-zone-lp").expect("the class key is drawn");
        cx.simulate_mouse_move(likely.center(), None, Modifiers::default());
        draw(cx);
        workbench.read_with(cx, |this, _| assert_eq!(this.pointed_zone, Some(Class::LikelyPathogenic)));
        let benign = cx.debug_bounds("welcome-zone-b").expect("drawn");
        cx.simulate_click(benign.center(), Modifiers::default());
        draw(cx);
        workbench.read_with(cx, |this, _| assert_eq!(this.pointed_zone, Some(Class::Benign)));
    }
}
