//! Regression and diagnostic tests for benign/likely-benign ERepo differences
//! and `Counting::Current` readiness on unmodified recorded inputs.
//!
//! Snapshot: `tests/data/erepo-2026-11-21.tsv` (13,864 rows).
//! - The VUS -> Benign and VUS -> Likely Benign tests use `Counting::AsRecorded`,
//!   matching `erepo_benchmark.rs` and `erepo_vus.rs`.
//! - The `Counting::Current` test is a **diagnostic** of rule/context gaps on
//!   unmodified recorded `met` strings (without inventing guide answers, gene
//!   decisions, or criteria), **not** a measure of clinical performance.

use classivar_core::benchmark::{parse_met, parse_snapshot};
use classivar_core::{
    Applied, AssessError, Assessment, Class, Counting, Direction, RuleSet, Strength, TodayLimits, Warning,
};

const SNAPSHOT: &str = include_str!("data/erepo-2026-11-21.tsv");

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
struct ExpectedBenign<'a> {
    allele: &'a str,
    panel: &'a str,
    met: &'a str,
    classic_class: Class,
    pathogenic_points: i32,
    benign_points: i32,
    total_points: i32,
}

const EXPECTED_VUS_TO_BENIGN: &[ExpectedBenign] = &[
    ExpectedBenign {
        allele: "CA180669",
        panel: "Hearing Loss VCEP",
        met: "PM3, PP1, PP4, BA1",
        classic_class: Class::Benign,
        pathogenic_points: 4,
        benign_points: -8,
        total_points: -4,
    },
    ExpectedBenign {
        allele: "CA200650",
        panel: "ACADVL VCEP",
        met: "BA1, PP4",
        classic_class: Class::Benign,
        pathogenic_points: 1,
        benign_points: -8,
        total_points: -7,
    },
    ExpectedBenign {
        allele: "CA245507",
        panel: "Limb Girdle Muscular Dystrophy VCEP",
        met: "PP3, BA1",
        classic_class: Class::Benign,
        pathogenic_points: 1,
        benign_points: -8,
        total_points: -7,
    },
    ExpectedBenign {
        allele: "CA8337646",
        panel: "ACADVL VCEP",
        met: "BP4, BA1, PP4_Moderate",
        classic_class: Class::Benign,
        pathogenic_points: 2,
        benign_points: -9,
        total_points: -7,
    },
];

#[test]
fn vus_to_benign_cases_match_exact_baseline_and_mechanism() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();

    let mut actual: Vec<_> = rows
        .iter()
        .filter(|row| row.class == Class::Vus)
        .filter_map(|row| {
            let applied = parse_met(rules, &row.met).ok()?;
            let a = rules.assess_as(&applied, Counting::AsRecorded).ok()?;
            if a.class() != Some(Class::Benign) {
                return None;
            }
            assert_eq!(a.points_class, Class::Benign, "{}", row.allele);
            assert!(!a.both_sides_met, "{}: pathogenic evidence is below LP and meets no table row", row.allele);
            assert!(a.conflicts.is_empty() && a.combination_overuse.is_empty(), "{}", row.allele);
            assert!(a.warnings.contains(&Warning::ConflictingEvidence), "{}", row.allele);
            assert!(a.table_rows.iter().all(|r| r.side() == Direction::Benign), "{}", row.allele);
            assert!(!rules.on_ba1_exception_list(Some(&row.allele)), "{}: not on BA1 exception list", row.allele);
            assert_eq!(
                rules.assess_today(&applied, TodayLimits::default()).unwrap().class(),
                Some(Class::Benign),
                "{}: BA1 still gives Benign when not on exception list",
                row.allele
            );
            assert!(
                applied.iter().any(|item| item.code == "BA1" && item.strength == Strength::StandAlone),
                "{}: expected BA1 StandAlone",
                row.allele
            );
            Some(ExpectedBenign {
                allele: &row.allele,
                panel: &row.panel,
                met: &row.met,
                classic_class: a.classic_class.expect("2015 table gives Benign"),
                pathogenic_points: a.pathogenic_points,
                benign_points: a.benign_points,
                total_points: a.total_points,
            })
        })
        .collect();

    let mut expected = EXPECTED_VUS_TO_BENIGN.to_vec();
    actual.sort();
    expected.sort();
    assert_eq!(actual, expected);

    // Only one row in the entire snapshot is on the BA1 exception list, and it does not apply BA1.
    let listed: Vec<_> = rows.iter().filter(|r| rules.on_ba1_exception_list(Some(&r.allele))).collect();
    assert_eq!(listed.len(), 1);
    assert_eq!((listed[0].allele.as_str(), listed[0].class), ("CA172210", Class::Pathogenic));
    assert!(!parse_met(rules, &listed[0].met).unwrap().iter().any(|a| a.code == "BA1"));
}

#[test]
fn vus_to_likely_benign_breakdown_matches_exact_baseline() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();

    let (mut total, mut one_supporting_alone, mut no_path_pts, mut with_path_pts) = (0, 0, 0, 0);
    let (mut table_vus, mut table_lb, mut table_benign) = (0, 0, 0);
    let mut table_benign_alleles = Vec::new();

    for row in rows.iter().filter(|r| r.class == Class::Vus) {
        let Ok(applied) = parse_met(rules, &row.met) else { continue };
        if applied.is_empty() {
            continue;
        }
        let Ok(a) = rules.assess_as(&applied, Counting::AsRecorded) else { continue };
        if a.class() != Some(Class::LikelyBenign) {
            continue;
        }
        total += 1;
        if applied.len() == 1 && applied[0].strength == Strength::Supporting && a.benign_points == -1 {
            one_supporting_alone += 1;
            assert_eq!(a.classic_class, Some(Class::Vus));
        }
        if a.pathogenic_points == 0 {
            no_path_pts += 1;
        } else {
            with_path_pts += 1;
        }
        match a.classic_class {
            Some(Class::Vus) => table_vus += 1,
            Some(Class::LikelyBenign) => table_lb += 1,
            Some(Class::Benign) => {
                table_benign += 1;
                table_benign_alleles.push(row.allele.as_str());
            }
            other => panic!("unexpected classic_class {other:?} for {}", row.allele),
        }
    }

    assert_eq!(total, 388);
    assert_eq!(one_supporting_alone, 256);
    assert_eq!(no_path_pts, 288);
    assert_eq!(with_path_pts, 100);
    assert_eq!(table_vus, 323);
    assert_eq!(table_lb, 63);
    assert_eq!(table_benign, 2);
    table_benign_alleles.sort();
    assert_eq!(table_benign_alleles, ["CA000456", "CA020488"]);
}

#[derive(Default)]
struct CurrentDiagnostic {
    scorable: usize,
    conflicts: usize,
    both_sides: usize,
    over_limit: usize,
    final_agrees: usize,
    table_agrees: usize,
    missing_guide_only: usize,
    disallowed_only: usize,
    both: usize,
    pm2_moderate: usize,
    de_novo_pairs: usize,
}

impl CurrentDiagnostic {
    fn accepted(&mut self, rules: &RuleSet, applied: &[Applied], panel: Class, current: Assessment) {
        self.scorable += 1;
        self.final_agrees += usize::from(current.class() == Some(panel));
        self.table_agrees += usize::from(current.classic_class == Some(panel));
        let historical = rules.assess_as(applied, Counting::AsRecorded).unwrap();
        if !current.conflicts.is_empty() {
            assert!(current.conflicts.iter().all(|pair| pair.a == "PS2" && pair.b == "PM6"));
            assert!(historical.class().is_some() && current.class().is_none());
            self.conflicts += 1;
        } else {
            assert_eq!(current.class(), historical.class(), "{applied:?}");
            if current.class().is_none() {
                if current.both_sides_met {
                    self.both_sides += 1;
                } else {
                    assert!(!current.combination_overuse.is_empty(), "{applied:?}");
                    self.over_limit += 1;
                }
            }
        }
    }

    fn rejected(&mut self, rules: &RuleSet, applied: &[Applied], error: AssessError) {
        assert!(
            matches!(error, AssessError::StrengthNotAllowed { .. } | AssessError::GuideAnswerRequired { .. }),
            "unexpected rejection: {error}"
        );
        // The engine reports the first error. Count rows with both problems only once.
        let needs_guide = applied.iter().any(|item| item.code == "PVS1");
        let disallowed = applied
            .iter()
            .any(|item| !rules.criterion(&item.code).unwrap().allowed_strengths().contains(&item.strength));
        match (needs_guide, disallowed) {
            (true, false) => self.missing_guide_only += 1,
            (false, true) => self.disallowed_only += 1,
            (true, true) => self.both += 1,
            (false, false) => panic!("unexplained rejection: {error}"),
        }
    }
}

#[test]
fn counting_current_diagnostic_on_unmodified_recorded_inputs() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();
    let mut d = CurrentDiagnostic::default();
    let mut with_evidence = 0;
    for row in &rows {
        let applied = parse_met(rules, &row.met).unwrap();
        if applied.is_empty() {
            continue;
        }
        with_evidence += 1;
        let has = |code: &str| applied.iter().any(|item| item.code == code);
        d.de_novo_pairs += usize::from(has("PS2") && has("PM6"));
        d.pm2_moderate += usize::from(applied.iter().any(|a| a.code == "PM2" && a.strength == Strength::Moderate));
        match rules.assess_as(&applied, Counting::Current) {
            Ok(current) => d.accepted(rules, &applied, row.class, current),
            Err(err) => d.rejected(rules, &applied, err),
        }
    }
    assert_eq!((rows.len(), with_evidence), (13_864, 13_578));
    assert_eq!((d.scorable, d.final_agrees, d.table_agrees), (8_901, 8_137, 8_277));
    assert_eq!((d.conflicts, d.both_sides, d.over_limit), (16, 4, 177));
    assert_eq!((d.missing_guide_only, d.disallowed_only, d.both), (2_756, 1_549, 372));
    assert_eq!(d.scorable + d.missing_guide_only + d.disallowed_only + d.both, with_evidence);
    assert_eq!(d.pm2_moderate, 1_598);
    assert_eq!(d.de_novo_pairs, 26);
}
