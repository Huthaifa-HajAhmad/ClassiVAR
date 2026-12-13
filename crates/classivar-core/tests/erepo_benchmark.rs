//! The engine against ClinGen expert-panel classifications (ERepo export of
//! 2026-11-21, `tests/data/erepo-2026-11-21.tsv`, made by
//! `scripts/erepo-snapshot.py`). The full report is `docs/review/BENCHMARK-erepo.md`.
//!
//! The floors are what the rules reached when the snapshot was taken. A rule
//! change that lowers them must say why in `docs/ROADMAP.md`, or be undone.

use classivar_core::benchmark::{parse_snapshot, summarize};
use classivar_core::{Class, RuleSet};

const SNAPSHOT: &str = include_str!("data/erepo-2026-11-21.tsv");

fn pathogenic_side(class: Class) -> bool {
    class > Class::Vus
}

#[test]
fn the_engine_reaches_the_panels_class_from_the_panels_own_criteria() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();
    assert!(rows.len() >= 13_000, "the snapshot is complete: {}", rows.len());
    let summary = summarize(rules, &rows);
    let share = summary.combined_agree as f64 / summary.with_evidence as f64;
    assert!(
        share >= 0.98,
        "agreement fell to {:.2}% ({} of {})",
        share * 100.0,
        summary.combined_agree,
        summary.with_evidence
    );
    assert!(
        summary.withheld_residual * 1000 <= summary.with_evidence * 2,
        "residual withheld in {} rows",
        summary.withheld_residual
    );
    assert!(summary.unreadable <= 10, "{} rows unreadable", summary.unreadable);
}

#[test]
fn independent_metrics_match_the_fixed_snapshot_baseline() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();
    let summary = summarize(rules, &rows);
    assert_eq!(summary.total_rows, 13_864, "denominator: all rows in the 2026-11-21 snapshot");
    assert_eq!(summary.no_evidence, 286, "rows with no met criterion");
    assert_eq!(summary.unreadable, 5, "rows with evidence that could not be scored");
    assert_eq!(summary.with_evidence, 13_578, "denominator: rows with at least one met criterion");
    assert_eq!(summary.scorable, 13_573, "denominator: scorable rows with evidence");
    assert_eq!(
        summary.combined_agree, 13_342,
        "combined final-or-table agreement out of {} rows with evidence",
        summary.with_evidence
    );
    assert_eq!(
        summary.final_agrees, 12_578,
        "direct engine final class matches out of {} scorable rows ({} with evidence)",
        summary.scorable, summary.with_evidence
    );
    assert_eq!(
        summary.withheld, 314,
        "actual engine withholding out of {} scorable rows ({} with evidence)",
        summary.scorable, summary.with_evidence
    );
    assert_eq!(summary.withheld_table_agrees, 307, "withheld rows where the 2015 table matches the panel");
    assert_eq!(summary.withheld_residual, 7, "residual withheld rows where neither final class nor 2015 table matches");
    assert_eq!(summary.withheld, summary.withheld_table_agrees + summary.withheld_residual);
}

#[test]
fn the_engine_never_puts_a_panels_class_on_the_other_side() {
    // A pathogenic call shown as benign, or the reverse, is the error that matters most.
    let rules = RuleSet::builtin().unwrap();
    for row in parse_snapshot(SNAPSHOT).unwrap() {
        let Ok(applied) = classivar_core::benchmark::parse_met(rules, &row.met) else { continue };
        let Ok(assessment) = rules.assess_as(&applied, classivar_core::Counting::AsRecorded) else { continue };
        let Some(class) = assessment.class() else { continue };
        let crossed =
            (pathogenic_side(row.class) && class < Class::Vus) || (row.class < Class::Vus && pathogenic_side(class));
        assert!(!crossed, "{} ({}): panel {:?}, engine {:?} from {}", row.allele, row.panel, row.class, class, row.met);
    }
}
