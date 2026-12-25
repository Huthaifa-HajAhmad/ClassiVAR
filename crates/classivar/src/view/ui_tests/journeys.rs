//! Both first-use routes through the actual window with public records and offline answers.
use super::first_review::{click, reveal};
use super::window::{draw, open};
use crate::view::investigation::Provider;
use classivar_core::{
    CaseFile,
    case::Origin,
    variant::{Build, VariantIdentity},
};
use classivar_sources::{Fetched, Finding, Measure, Tool, allele_registry::Lookup as Found};
use gpui::{TestAppContext, px, size};
use gpui_kit::component::ThemeMode;

const INPUT: &str = "19-38500636-C-T";

fn ryr1() -> VariantIdentity {
    VariantIdentity {
        allele_id: Some("CA024770".into()),
        grch38: Some("NC_000019.10:g.38500636C>T".into()),
        grch37: Some("NC_000019.9:g.38991276C>T".into()),
        gene: Some("RYR1".into()),
        checked_on: "2026-12-14".into(),
        checked_with: "ClinGen Allele Registry".into(),
        clinvar_variation: Some(65979),
        dbsnp: Some(118192124),
        mane_select: None,
        protein: None,
        coding: Vec::new(),
    }
}

#[gpui::test]
fn coordinate_to_a_saved_finding_never_counts_or_verifies_it(cx: &mut TestAppContext) {
    let (view, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1240.), px(900.)));
    click(cx, "welcome-guided");
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value(INPUT, window, cx));
        assert!(this.variant_needs_build(cx));
        assert!(this.checked_change(cx).is_none());
        this.variant.build = Some(Build::GRCh38);
        this.start_registry_lookup(
            INPUT.into(),
            || {
                Ok(Fetched {
                    source: "ClinGen Allele Registry",
                    fetched_on: "2026-12-14".into(),
                    value: Found::Found(vec![ryr1()]),
                })
            },
            cx,
        );
    });
    cx.run_until_parked();
    click(cx, "step-evidence");
    assert!(cx.debug_bounds("fetch-ensembl").is_some());
    assert!(cx.debug_bounds("fetch-protvar").is_some());
    assert!(cx.debug_bounds("fetch-gnomad").is_some());
    click(cx, "step-criteria");
    click(cx, "explain-step");
    assert!(cx.debug_bounds("concept-population").is_some());
    click(cx, "find-evidence");
    assert!(cx.debug_bounds("fetch-gnomad").is_some());
    view.update_in(cx, |this, _, cx| {
        assert_eq!(this.checked_change(cx).unwrap().to_string(), "chr19:g.38500636C>T");
        this.fetch_public(
            Provider::GnomAd,
            |_| {
                Ok(vec![Finding {
                    source: "gnomAD v4.1 exomes".into(),
                    text: "1 of 1461264 alleles (AF 6.843e-7), 0 homozygotes".into(),
                    pmids: vec![],
                    measure: None,
                    population: None,
                }])
            },
            cx,
        );
    });
    cx.run_until_parked();
    click(cx, "keep-gnomad-0");
    click(cx, "observation-done");
    view.read_with(cx, |this, _| assert_eq!(this.review.observations.len(), 1, "the finding is kept"));
    click(cx, "step-criteria");
    assert!(cx.debug_bounds("guided-question").is_some());
    view.update_in(cx, |this, window, cx| {
        let case = CaseFile::from_json(&this.case_file(cx).to_json(), this.rules).unwrap();
        let item = &case.review.observations[0];
        assert_eq!(item.origin, Origin::Documented);
        assert!(item.source.contains("38500636C>T") && item.finding.contains("1 of 1461264"));
        assert!(!item.verified && item.codes.is_empty() && case.today.is_empty());
        this.apply_case(case, window, cx);
        this.investigate();
    });
    draw(cx);
    assert!(cx.debug_bounds("keep-gnomad-0").is_none());
    view.read_with(cx, |this, _| assert_eq!(this.review.observations.len(), 1));
}

#[gpui::test]
fn a_failed_request_empty_data_and_an_edited_variant_are_distinct(cx: &mut TestAppContext) {
    let (view, cx) = super::guided::guided(cx, ThemeMode::Dark);
    click(cx, "step-evidence");
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value(INPUT, window, cx));
        this.variant.checked_text = Some(INPUT.into());
        this.variant.identity = Some(ryr1());
        this.fetch_public(Provider::GnomAd, |_| Err("Service offline".into()), cx);
        this.fetch_public(Provider::Ensembl, |_| Ok(Vec::new()), cx);
    });
    cx.run_until_parked();
    draw(cx);
    assert!(cx.debug_bounds("gnomad-failed").is_some());
    assert!(cx.debug_bounds("ensembl-empty").is_some());
    assert!(cx.debug_bounds("gnomad-empty").is_none());
    view.update_in(cx, |this, _, cx| this.fetch_public(Provider::GnomAd, |_| Ok(Vec::new()), cx));
    cx.run_until_parked();
    draw(cx);
    assert!(cx.debug_bounds("gnomad-empty").is_some());
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value("CA003404", window, cx));
    });
    draw(cx);
    assert!(cx.debug_bounds("gnomad-empty").is_none() && cx.debug_bounds("fetch-gnomad").is_none());
}

#[gpui::test]
fn a_found_score_stays_hidden_until_one_prediction_tool_is_chosen(cx: &mut TestAppContext) {
    let (view, cx) = super::guided::guided(cx, ThemeMode::Light);
    click(cx, "step-evidence");
    let found = |source: &str, tool, value| Finding {
        source: source.into(),
        text: format!("score {value}"),
        pmids: vec![],
        measure: Some(Measure::Score { tool, value }),
        population: None,
    };
    let scores =
        vec![found("REVEL (gnomAD v4.1)", Tool::Revel, 0.828), found("SpliceAI (gnomAD v4.1)", Tool::SpliceAi, 0.0)];
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value(INPUT, window, cx));
        this.variant.checked_text = Some(INPUT.into());
        this.variant.identity = Some(ryr1());
        this.fetch_public(Provider::GnomAd, |_| Ok(scores), cx);
    });
    cx.run_until_parked();
    draw(cx);
    assert!(cx.debug_bounds("hidden-gnomad-0").is_some() && cx.debug_bounds("hidden-gnomad-1").is_some());
    let kept = ["keep-gnomad-0", "keep-gnomad-1"];
    assert!(kept.iter().all(|id| cx.debug_bounds(id).is_none()), "keeping a hidden score would show it");
    assert!(cx.debug_bounds("predictor-tool-missing").is_none());
    view.update_in(cx, |this, _, cx| {
        this.review.prediction_tool = Some("tool-of-other-rules".into());
        cx.notify();
    });
    draw(cx);
    assert!(cx.debug_bounds("hidden-gnomad-0").is_some(), "these rules have no limits for the saved tool");
    assert!(cx.debug_bounds("predictor-tool-missing").is_some());
    click(cx, "predictor-tool-revel");
    assert!(cx.debug_bounds("hidden-gnomad-0").is_none() && kept.iter().all(|id| cx.debug_bounds(id).is_some()));
    assert!(cx.debug_bounds("predictor-tool-revel").is_none(), "the question is answered");
    view.read_with(cx, |this, _| {
        assert_eq!(this.review.prediction_tool.as_deref(), Some("revel"));
        assert!(this.today.is_empty(), "a choice applies nothing");
    });
}

#[gpui::test]
fn a_small_duplication_is_asked_about_everywhere_but_at_protvar(cx: &mut TestAppContext) {
    let (view, cx) = super::guided::guided(cx, ThemeMode::Light);
    click(cx, "step-evidence");
    let look = |hgvs: &str, cx: &mut gpui::VisualTestContext| {
        view.update_in(cx, |this, window, cx| {
            this.boxes.variant.update(cx, |input, cx| input.set_value(INPUT, window, cx));
            this.variant.checked_text = Some(INPUT.into());
            this.variant.identity = Some(VariantIdentity { grch38: Some(hgvs.into()), ..ryr1() });
        });
        draw(cx);
        ["fetch-gnomad", "fetch-ensembl", "fetch-protvar", "protvar-not-covered"]
            .map(|id| cx.debug_bounds(id).is_some())
    };
    assert_eq!(look("NC_000017.11:g.43057065dup", cx), [true, true, false, true]);
    assert_eq!(look("NC_000019.10:g.38500636C>T", cx), [true, true, true, false]);
    assert_eq!(look("NC_000017.11:g.43000000_43090000del", cx), [false; 4], "too large for these sources");
}

#[gpui::test]
fn each_explanation_is_optional_and_leaves_the_case_unchanged(cx: &mut TestAppContext) {
    for (theme, width, height) in [(ThemeMode::Dark, 960., 600.), (ThemeMode::Light, 1240., 900.)] {
        let (view, cx) = super::guided::guided(cx, theme);
        cx.simulate_resize(size(px(width), px(height)));
        let baseline = view.read_with(cx, |this, cx| this.case_file(cx));
        let steps = view.read_with(cx, |this, _| this.rules.path.as_ref().unwrap());
        for (i, step) in steps.iter().enumerate() {
            view.update_in(cx, |this, _, cx| {
                this.go_to_step(i);
                cx.notify()
            });
            click(cx, "explain-step");
            let id = Box::leak(format!("concept-{}", step.id).into_boxed_str());
            assert!(cx.debug_bounds(id).is_some(), "{}", step.id);
            click(cx, "explain-step");
            assert!(cx.debug_bounds(id).is_none());
            view.read_with(cx, |this, cx| assert_eq!(this.case_file(cx), baseline));
        }
    }
}

#[gpui::test]
fn a_first_report_review_preserves_the_labs_words_separately(cx: &mut TestAppContext) {
    use classivar_sources::clinvar::parse_variation;
    let (view, cx) = open(cx, ThemeMode::Dark);
    cx.simulate_resize(size(px(1240.), px(900.)));
    click(cx, "welcome-reported");
    assert!(cx.debug_bounds("variant-page").is_some());
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value("VCV000017677", window, cx));
        this.start_registry_lookup(
            "VCV000017677".into(),
            || {
                Ok(Fetched {
                    source: "ClinGen Allele Registry",
                    fetched_on: "2026-11-21".into(),
                    value: Found::Found(vec![super::case::brca1()]),
                })
            },
            cx,
        );
    });
    cx.run_until_parked();
    view.update_in(cx, |this, _, cx| {
        assert_eq!(this.clinvar_variation_id(cx), Some(17677));
        this.start_clinvar_import(
            || {
                let xml = include_str!("../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
                let mut data = parse_variation(xml).unwrap().unwrap();
                data.submissions.retain(|s| s.accession == "SCV000271320");
                Ok(Fetched { source: "ClinVar", fetched_on: "2026-11-21".into(), value: Some(data) })
            },
            cx,
        );
    });
    cx.run_until_parked();
    draw(cx);
    assert!(cx.debug_bounds("submission-source").is_some());
    assert!(cx.debug_bounds("matrix-mention-PVS1").is_some());
    reveal(&view, cx, "capture-narrative", 900.);
    click(cx, "capture-narrative");
    reveal(&view, cx, "observation-done", 900.);
    click(cx, "observation-done");
    view.read_with(cx, |this, cx| {
        let saved = CaseFile::from_json(&this.case_file(cx).to_json(), this.rules).unwrap();
        let item = &saved.review.observations[0];
        assert_eq!(item.source, "SCV000271320");
        assert_eq!(item.finding, saved.records[0].source.as_ref().unwrap().narrative);
        assert!(saved.today.is_empty() && saved.records[0].criteria.is_empty() && !item.verified);
    });
}

#[gpui::test]
fn leaving_during_a_lookup_cannot_attach_the_answer_to_another_case(cx: &mut TestAppContext) {
    let (view, cx) = super::guided::guided(cx, ThemeMode::Dark);
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value(INPUT, window, cx));
        this.variant.checked_text = Some(INPUT.into());
        this.variant.identity = Some(ryr1());
        this.investigate();
        this.fetch_public(Provider::GnomAd, |_| Err("Old result".into()), cx);
        this.clear_case(window, cx);
        this.investigate();
    });
    cx.run_until_parked();
    draw(cx);
    assert!(cx.debug_bounds("gnomad-failed").is_none());
    view.read_with(cx, |this, _| assert!(this.investigation.searches.is_empty()));
}

/// Moving to another step and back is not a new case: the answers stay.
#[gpui::test]
fn leaving_the_evidence_step_keeps_the_public_searches(cx: &mut TestAppContext) {
    let (view, cx) = super::guided::guided(cx, ThemeMode::Dark);
    view.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value(INPUT, window, cx));
        this.variant.checked_text = Some(INPUT.into());
        this.variant.identity = Some(ryr1());
        this.investigate();
        this.fetch_public(Provider::GnomAd, |_| Err("Service unavailable".into()), cx);
    });
    cx.run_until_parked();
    click(cx, "step-criteria");
    click(cx, "step-evidence");
    assert!(cx.debug_bounds("gnomad-failed").is_some(), "the failed search still says it failed");
}

#[gpui::test]
fn comparing_two_public_submissions_does_not_add_an_observation_or_evidence(cx: &mut TestAppContext) {
    use classivar_sources::clinvar::parse_variation;
    let (view, cx) = open(cx, ThemeMode::Light);
    click(cx, "welcome-reported");
    view.update_in(cx, |this, _, cx| {
        let xml = include_str!("../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
        let mut data = parse_variation(xml).unwrap().unwrap();
        data.submissions.retain(|s| matches!(s.accession.as_str(), "SCV000271320" | "SCV007449512"));
        this.finish_clinvar_import(
            Ok(Fetched { source: "ClinVar", fetched_on: "2026-11-21".into(), value: Some(data) }),
            cx,
        );
        assert_eq!(this.records.len(), 2);
        this.investigation.report = Some(0);
        this.investigation.compare = Some(1);
    });
    draw(cx);
    assert!(cx.debug_bounds("cross-lab-overlap").is_some());
    assert!(cx.debug_bounds("overlap-citations").is_some());
    view.read_with(cx, |this, _| assert!(this.today.is_empty() && this.review.is_empty()));
}

#[gpui::test]
fn scenarios_are_read_only_and_can_return_to_the_original_question(cx: &mut TestAppContext) {
    let (view, cx) = open(cx, ThemeMode::Light);
    cx.simulate_resize(size(px(1540.), px(1340.)));
    let before = view.update_in(cx, |this, window, cx| {
        this.load_real_case(window, cx);
        this.set_guided(true);
        this.case_file(cx)
    });
    click(cx, "review-summary-open");
    assert!(cx.debug_bounds("decision-impact-open-BA1").is_none());
    click(cx, "decision-impact-toggle");
    click(cx, "decision-impact-open-BA1");
    assert!(cx.debug_bounds("about-page-BA1").is_some());
    view.read_with(cx, |this, cx| {
        assert!(!this.review_layout.summary);
        assert_eq!(this.guided, Some(0));
        assert_eq!(this.case_file(cx), before);
    });
}
