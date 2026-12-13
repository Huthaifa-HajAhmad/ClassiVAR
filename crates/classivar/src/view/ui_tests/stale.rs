//! Answers from the sources that arrive after the curator has moved on. An
//! answer for a check that is no longer current must not show, whatever order
//! the answers come back in. The answers are supplied by the test, so no
//! service is called, and GPUI's test platform decides the order (the seed in
//! each `#[gpui::test]` fixes it).
//!
//! Explicit imports on purpose (see `window.rs`).

use classivar_sources::Fetched;
use classivar_sources::allele_registry::Lookup as Found;
use classivar_sources::clingen::ClinGenGene;
use classivar_sources::clinvar::ClinVarVariation;
use gpui::TestAppContext;
use gpui_kit::component::ThemeMode;

use super::window::open;
use crate::view::{Lookup, Workbench};

fn fetched<T>(value: T) -> Fetched<T> {
    Fetched { source: "test", fetched_on: "2026-12-12".into(), value }
}

fn gene(symbol: &str) -> ClinGenGene {
    ClinGenGene { symbol: symbol.into(), curations: Vec::new() }
}

#[gpui::test(seeds(0, 1, 2, 3, 4, 5, 6, 7))]
fn an_answer_from_an_older_gene_check_never_replaces_a_newer_one(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, _, cx| {
        this.lookup_id += 1;
        let older = this.lookup_id;
        this.lookup_id += 1;
        let newer = this.lookup_id;
        // Both tasks are kept, so the older answer really arrives after the newer check started.
        this._lookup_tasks = vec![
            Workbench::start_lookup(older, "clingen", cx, move || Ok(fetched(gene("OLDER"))), |g| &mut g.clingen),
            Workbench::start_lookup(newer, "clingen", cx, move || Ok(fetched(gene("NEWER"))), |g| &mut g.clingen),
        ];
    });
    cx.run_until_parked();
    workbench.read_with(cx, |this, _| match &this.gene.clingen {
        Lookup::Done(found) => assert_eq!(found.value.symbol, "NEWER", "the older answer was shown"),
        _ => panic!("the newer answer should be on screen"),
    });
}

fn clinvar(accession: &str) -> ClinVarVariation {
    ClinVarVariation { accession: accession.into(), name: "test".into(), submissions: Vec::new() }
}

#[gpui::test(seeds(0, 1, 2, 3, 4, 5, 6, 7))]
fn an_older_clinvar_import_never_replaces_a_newer_one(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, _, cx| {
        // Both imports stay alive, as they do when the curator presses the button twice.
        this.start_clinvar_import(|| Ok(fetched(Some(clinvar("VCV-OLDER")))), cx);
        this.start_clinvar_import(|| Ok(fetched(Some(clinvar("VCV-NEWER")))), cx);
    });
    cx.run_until_parked();
    workbench.read_with(cx, |this, _| match &this.variant.clinvar {
        Lookup::Done(found) => {
            assert_eq!(found.value.as_ref().map(|v| v.accession.as_str()), Some("VCV-NEWER"), "the older import showed")
        }
        _ => panic!("the newer import should be on screen"),
    });
}

#[gpui::test]
fn a_registry_answer_for_an_earlier_text_is_dropped_when_the_new_text_cannot_be_checked(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, window, cx| {
        this.boxes.variant.update(cx, |input, cx| input.set_value("NM_007294.4:c.5266dup", window, cx));
        this.start_registry_lookup("NM_007294.4:c.5266dup".into(), || Ok(fetched(Found::NotFound)), cx);
        // The curator replaces the text with one that is not a variant, and checks it. The first check is still running.
        this.boxes.variant.update(cx, |input, cx| input.set_value("p.Gly", window, cx));
        this.check_variant(cx);
        assert!(this.variant.problem.is_some(), "the new text is refused in words, without a network call");
    });
    cx.run_until_parked();
    workbench.read_with(cx, |this, _| {
        assert!(matches!(this.variant.lookup, Lookup::Idle), "the answer for the old text must not show");
        assert!(this.variant.identity.is_none());
    });
}
