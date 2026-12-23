//! The browser's variant box reads with the core reader and says what is missing.

use classivar_core::variant::Build;
use classivar_wasm::notation::recognize;
use classivar_wasm::notation_dto::RecognizedStatus;

#[test]
fn a_bare_position_waits_for_a_build_and_mitochondrial_ones_do_not() {
    let bare = recognize("19-38500636-C-T", None);
    assert_eq!((bare.status, bare.needs_build, bare.effective_build), (RecognizedStatus::NeedsBuild, true, None));
    let chosen = recognize("19-38500636-C-T", Some(Build::GRCh38));
    assert_eq!((chosen.status, chosen.effective_build), (RecognizedStatus::Valid, Some(Build::GRCh38)));
    assert_eq!(recognize("MT-3243-A-G", None).status, RecognizedStatus::Valid, "both builds share this sequence");
}

#[test]
fn a_named_build_that_differs_from_the_selected_one_is_a_problem() {
    for text in ["NC_000019.10:g.38500636C>T", "NC_000019.10:38500635:C:T", "19-38500636-C-T (hg38)"] {
        let conflict = recognize(text, Some(Build::GRCh37));
        assert_eq!(conflict.status, RecognizedStatus::Problem, "{text}");
        assert!(conflict.build_conflict.is_some_and(|m| m.contains("GRCh38") && m.contains("GRCh37")), "{text}");
        assert_eq!(conflict.effective_build, None, "{text}");
    }
    // A transcript position is the same on both builds, so the selected build does not matter.
    assert_eq!(recognize("NM_000540.3:c.7354C>T", Some(Build::GRCh37)).status, RecognizedStatus::Valid);
}

#[test]
fn a_protein_change_alone_is_refused_and_still_shown() {
    let read = recognize("p.Arg2452Trp", None);
    assert_eq!((read.status, read.protein.as_deref()), (RecognizedStatus::Problem, Some("p.Arg2452Trp")));
}

#[test]
fn damaged_accessions_the_old_browser_reader_accepted_are_refused() {
    for text in ["NM_1.2:c.", "NM_000540..3:c.7354C>T"] {
        assert_eq!(recognize(text, None).status, RecognizedStatus::Problem, "{text}");
    }
}
