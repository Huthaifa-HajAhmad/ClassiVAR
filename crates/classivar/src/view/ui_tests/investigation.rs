use super::guided::guided;
use super::window::draw;
use gpui::{TestAppContext, VisualTestContext};
use gpui_kit::component::ThemeMode;

fn click(cx: &mut VisualTestContext, selector: &'static str) {
    draw(cx);
    let bounds = cx.debug_bounds(selector).unwrap_or_else(|| panic!("missing {selector}"));
    cx.simulate_click(bounds.center(), Default::default());
    draw(cx);
}

#[gpui::test]
fn investigate_before_applying_any_criterion(cx: &mut TestAppContext) {
    for theme in [ThemeMode::Light, ThemeMode::Dark] {
        let (workbench, cx) = guided(cx, theme);
        for (w, h) in [(1240., 900.), (960., 600.)] {
            cx.simulate_resize(gpui::size(gpui::px(w), gpui::px(h)));
            click(cx, "step-evidence");
            // Add observation ends the page; a short window scrolls to it first.
            workbench.update_in(cx, |this, _, _| this.handles.page_scroll.scroll_to_bottom());
            click(cx, "add-observation");
            assert!(cx.debug_bounds("observation-editor").is_some());
            workbench.update_in(cx, |this, _, _| this.handles.page_scroll.scroll_to_bottom());
            click(cx, "observation-done");
            click(cx, "step-criteria");
            workbench.read_with(cx, |this, _| assert!(this.today.is_empty()));
        }
    }
}

#[gpui::test]
fn imported_report_opens_the_source_and_keeps_my_findings_separate(cx: &mut TestAppContext) {
    use crate::view::Mode;
    use classivar_core::{CaseFile, case::Origin};
    use classivar_sources::{Fetched, clinvar::parse_variation};
    let (workbench, cx) = super::window::open(cx, ThemeMode::Dark);
    let xml = include_str!("../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    workbench.update_in(cx, |this, _, cx| {
        this.set_mode(Mode::ReportedVariant);
        this.go_to(crate::view::Step::Variant);
        let mut data = parse_variation(xml).unwrap().unwrap();
        data.submissions.retain(|s| s.accession == "SCV000271320");
        this.finish_clinvar_import(
            Ok(Fetched { source: "ClinVar", fetched_on: "2026-11-21".into(), value: Some(data) }),
            cx,
        );
    });
    draw(cx);
    assert!(cx.debug_bounds("submission-source").is_some());
    workbench.update_in(cx, |this, window, cx| {
        this.add_observation(Some(0), Some("PVS1".into()), window, cx);
    });
    click(cx, "field-Observation");
    cx.simulate_input("BRCA1 c.5266dup");
    draw(cx);
    workbench.update_in(cx, |this, window, cx| {
        let case = this.case_file(cx);
        let loaded = CaseFile::from_json(&case.to_json(), this.rules).unwrap();
        assert_eq!(loaded.review.observations[0].finding, "BRCA1 c.5266dup");
        assert_eq!(loaded.review.observations[0].origin, Origin::Unknown);
        assert!(loaded.review.observations[0].codes.contains("PVS1"));
        assert!(loaded.today.is_empty() && loaded.records[0].criteria.is_empty());
        this.apply_case(loaded, window, cx);
        this.remove_record(0, window, cx);
        assert_eq!(this.review.observations[0].report, None);
        assert_eq!(this.review.observations[0].source, "SCV000271320");
    });
    draw(cx);
}

#[gpui::test]
fn different_conditions_never_share_a_comparison_matrix(cx: &mut TestAppContext) {
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.investigate();
        this.investigation.report = Some(1);
    });
    draw(cx);
    assert!(cx.debug_bounds("interpretation-matrix").is_some());
    assert!(cx.debug_bounds("matrix-conclusions").is_some());
    workbench.update_in(cx, |this, _, _| this.investigation.compare = Some(0));
    draw(cx);
    assert!(cx.debug_bounds("interpretation-matrix").is_none());
}

#[gpui::test]
fn cancelling_an_empty_observation_leaves_no_saved_entry(cx: &mut TestAppContext) {
    let (workbench, cx) = guided(cx, ThemeMode::Light);
    click(cx, "step-evidence");
    click(cx, "add-observation");
    click(cx, "observation-back");
    workbench.read_with(cx, |this, _| assert!(this.review.observations.is_empty()));
}

#[gpui::test]
fn a_mentioned_code_opens_the_report_without_applying_it(cx: &mut TestAppContext) {
    use crate::view::{Editing, Mode};
    use classivar_sources::clinvar::parse_variation;
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    let xml = include_str!("../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    workbench.update_in(cx, |this, _, _| {
        this.set_mode(Mode::ReportedVariant);
        let data = parse_variation(xml).unwrap().unwrap();
        this.records = crate::view::clinvar_records::import_plan(&data, &Default::default(), 30, "2026-11-21").records;
        this.records.retain(|r| r.source.as_ref().unwrap().accession == "SCV000271320");
        this.investigate();
    });
    draw(cx);
    assert!(cx.debug_bounds("matrix-mention-PVS1").is_some());
    click(cx, "mentioned-PVS1");
    workbench.read_with(cx, |this, _| {
        assert!(this.editing == Editing::Record(0));
        assert_eq!(this.about.as_deref(), Some("PVS1"));
        assert!(this.today.is_empty() && this.records[0].evidence.is_empty());
    });
}

#[gpui::test]
fn guided_suggestion_changes_the_question_only(cx: &mut TestAppContext) {
    let (workbench, cx) = guided(cx, ThemeMode::Light);
    click(cx, "guided-next-step");
    workbench.read_with(cx, |this, _| {
        assert_eq!(this.guided, Some(1));
        assert!(this.today.is_empty() && this.review.is_empty());
    });
}

#[gpui::test]
fn capture_submitter_text_without_confirming_it(cx: &mut TestAppContext) {
    use crate::view::Mode;
    use classivar_core::case::Origin;
    use classivar_sources::clinvar::parse_variation;
    let (workbench, cx) = super::window::open(cx, ThemeMode::Dark);
    let xml = include_str!("../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    workbench.update_in(cx, |this, _, _| {
        this.set_mode(Mode::ReportedVariant);
        let data = parse_variation(xml).unwrap().unwrap();
        this.records = crate::view::clinvar_records::import_plan(&data, &Default::default(), 30, "2026-11-21").records;
        this.records.retain(|r| r.source.as_ref().unwrap().accession == "SCV000271320");
        this.investigate();
    });
    click(cx, "capture-narrative");
    workbench.read_with(cx, |this, _| {
        let item = &this.review.observations[0];
        assert_eq!(item.finding, this.records[0].source.as_ref().unwrap().narrative);
        assert_eq!(item.origin, Origin::Documented);
        assert!(!item.verified && item.codes.is_empty() && this.today.is_empty());
    });
}

#[gpui::test]
fn a_linked_observation_appears_in_comparison_before_scoring(cx: &mut TestAppContext) {
    let (workbench, cx) = super::window::open(cx, ThemeMode::Dark);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.today.clear();
        this.investigate();
        this.investigation.report = Some(1);
        this.add_observation(None, Some("PS4".into()), window, cx);
    });
    click(cx, "field-Observation");
    cx.simulate_input("RYR1 c.7354C>T");
    click(cx, "observation-done");
    assert!(cx.debug_bounds("matrix-finding-PS4").is_some());
    workbench.read_with(cx, |this, _| assert!(this.today.is_empty()));
}

/// An import of many labs would make a wall of chips; from five reports on, the report
/// is chosen from a menu, on Evidence and on Criteria alike.
#[gpui::test]
fn many_lab_reports_are_chosen_from_a_menu(cx: &mut TestAppContext) {
    use crate::view::{Editing, Step};
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.go_to(Step::Evidence);
        this.investigation.report = Some(0);
    });
    draw(cx);
    assert!(cx.debug_bounds("investigate-report-chips").is_some(), "two reports are chips");
    workbench.update_in(cx, |this, window, cx| {
        for _ in 0..4 {
            this.add_record(window, cx);
        }
        this.go_to(Step::Evidence);
    });
    draw(cx);
    assert!(cx.debug_bounds("investigate-report-menu").is_some(), "six reports are a menu");
    assert!(cx.debug_bounds("investigate-report-chips").is_none());
    workbench.update_in(cx, |this, _, _| {
        this.go_to(Step::Criteria);
        this.editing = Editing::Record(0);
    });
    draw(cx);
    assert!(cx.debug_bounds("record-menu").is_some(), "the criteria's report is a menu too");
}

/// Importing while the Evidence page is open shows the imported reports at once.
#[gpui::test]
fn an_import_on_the_evidence_page_shows_a_report(cx: &mut TestAppContext) {
    use classivar_sources::{Fetched, clinvar::parse_variation};
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    let xml = include_str!("../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    workbench.update_in(cx, |this, _, cx| {
        this.go_to(crate::view::Step::Evidence);
        let mut data = parse_variation(xml).unwrap().unwrap();
        data.submissions.retain(|s| s.accession == "SCV000271320");
        this.finish_clinvar_import(
            Ok(Fetched { source: "ClinVar", fetched_on: "2026-11-21".into(), value: Some(data) }),
            cx,
        );
    });
    draw(cx);
    assert!(cx.debug_bounds("submission-source").is_some(), "the imported report is open");
    workbench.update(cx, |this, _| {
        assert!(this.mode == crate::view::Mode::ReportedVariant, "the result can compare with the imported report");
    });
}

/// Reading a lab's report never changes whose evidence the criteria edit. "Reconstruct
/// its criteria" opens the lab's record on the Criteria step, and "Back to my
/// assessment" returns to today's evidence.
#[gpui::test]
fn reading_a_report_keeps_today_until_the_curator_reconstructs_it(cx: &mut TestAppContext) {
    use crate::view::{Editing, Step};
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.go_to(Step::Evidence);
        this.read_report(1);
    });
    draw(cx);
    workbench.update(cx, |this, _| assert!(this.editing == Editing::Today, "reading is not editing"));
    click(cx, "reconstruct");
    workbench.update(cx, |this, _| {
        assert!(this.editing == Editing::Record(1), "reconstructing edits the lab's record");
        assert!(this.step == Step::Criteria, "and opens its criteria");
    });
    click(cx, "back-to-today");
    workbench.update(cx, |this, _| assert!(this.editing == Editing::Today, "back to today's evidence"));
}

/// The reports stay on the Evidence page however the curator gets there: after a
/// saved case opens (no report chosen yet) and after the chosen report is deleted.
#[gpui::test]
fn the_evidence_page_always_shows_the_reports_a_case_has(cx: &mut TestAppContext) {
    use crate::view::Step;
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.investigation.report = None;
        this.go_to(Step::Evidence);
    });
    draw(cx);
    assert!(cx.debug_bounds("investigate-report-chips").is_some(), "no report chosen yet");
    workbench.update(cx, |this, _| this.investigation.report = Some(9));
    draw(cx);
    assert!(cx.debug_bounds("investigate-report-chips").is_some(), "the chosen report is gone");
}

/// A lab record entered by hand can be compared with today, like an imported one.
#[gpui::test]
fn a_record_added_by_hand_can_be_compared_with_today(cx: &mut TestAppContext) {
    use crate::view::Step;
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.start_guided();
        this.go_to(Step::Evidence);
        this.add_record(window, cx);
        this.go_to(Step::Result);
    });
    draw(cx);
    assert!(cx.debug_bounds("view-compare").is_some(), "Compare reports is offered");
}

/// Removing a lab record keeps the Evidence page's chosen and compared reports
/// pointing at the same labs (or at none), so the page never reads a removed one.
#[gpui::test]
fn removing_a_report_keeps_the_compared_report_valid(cx: &mut TestAppContext) {
    use crate::view::Step;
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.go_to(Step::Evidence);
        this.read_report(0);
        this.investigation.compare = Some(1);
        this.remove_record(1, window, cx);
    });
    draw(cx);
    workbench.update(cx, |this, _| {
        assert!(this.investigation.compare.is_none(), "the compared report was removed");
        assert_eq!(this.investigation.report, Some(0), "the chosen report stays");
    });
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.read_report(1);
        this.investigation.compare = Some(0);
        this.remove_record(0, window, cx);
    });
    draw(cx);
    workbench.update(cx, |this, _| {
        assert_eq!(this.investigation.report, Some(0), "the chosen report moved up with its lab");
        assert!(this.investigation.compare.is_none());
    });
}

/// "Edit unfinished report" opens the Evidence page on that report, with its form.
#[gpui::test]
fn editing_an_unfinished_report_shows_that_report(cx: &mut TestAppContext) {
    use crate::view::{Editing, Mode, Step};
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.records[0].class = None;
        this.mode = Mode::ReportedVariant;
        this.comparison = true;
        this.read_report(1);
        this.go_to(Step::Result);
    });
    click(cx, "edit-incomplete-report");
    workbench.update(cx, |this, _| {
        assert!(this.step == Step::Evidence);
        assert!(this.editing == Editing::Record(0));
        assert_eq!(this.investigation.report, Some(0), "the page shows the report being edited");
    });
}

/// With today's evidence open, the criteria list offers to copy a lab's evidence.
#[gpui::test]
fn todays_criteria_offer_to_copy_a_reports_evidence(cx: &mut TestAppContext) {
    use crate::view::Step;
    let (workbench, cx) = super::window::open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.set_guided(false);
        this.go_to(Step::Criteria);
    });
    draw(cx);
    assert!(cx.debug_bounds("copy-latest").is_some(), "Copy evidence from the lab is offered");
}
