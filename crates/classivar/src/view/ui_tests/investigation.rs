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
            click(cx, "investigate");
            click(cx, "add-observation");
            assert!(cx.debug_bounds("observation-editor").is_some());
            click(cx, "observation-done");
            click(cx, "investigation-back");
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
        this.toggle_case_details();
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
    click(cx, "investigate");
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
