//! Regression tests for the 16 ERepo snapshot rows where the expert panel
//! recorded Uncertain Significance (VUS) while the engine's final class is
//! Likely Pathogenic (15) or Pathogenic (1).
//!
//! Snapshot: `tests/data/erepo-2026-11-21.tsv` (scored with `Counting::AsRecorded`,
//! matching `erepo_benchmark.rs`). Detailed breakdown: `docs/review/VUS-DIFFERENCES.md`.

use classivar_core::benchmark::{parse_met, parse_snapshot};
use classivar_core::{Class, Counting, RuleSet, Warning};

const SNAPSHOT: &str = include_str!("data/erepo-2026-11-21.tsv");

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
struct ExpectedCase<'a> {
    allele: &'a str,
    panel: &'a str,
    met: &'a str,
    final_class: Class,
    classic_class: Class,
    pathogenic_points: i32,
    benign_points: i32,
    total_points: i32,
}

const EXPECTED: &[ExpectedCase] = &[
    ExpectedCase {
        allele: "CA125340",
        panel: "Hemoglobinopathy VCEP",
        met: "PM3_Strong, PS4, BP4, PS3_Supporting, PP1_Moderate, PM2_Supporting",
        final_class: Class::Pathogenic,
        classic_class: Class::Pathogenic,
        pathogenic_points: 12,
        benign_points: -1,
        total_points: 11,
    },
    ExpectedCase {
        allele: "CA351736",
        panel: "RASopathy VCEP",
        met: "PP2, PS3, PM1, PM2",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 9,
        benign_points: 0,
        total_points: 9,
    },
    ExpectedCase {
        allele: "CA229334",
        panel: "Phenylketonuria VCEP",
        met: "PM2, PP4_Moderate, PM3_Strong, BP4",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 8,
        benign_points: -1,
        total_points: 7,
    },
    ExpectedCase {
        allele: "CA308126441",
        panel: "Malignant Hyperthermia Susceptibility VCEP",
        met: "BS2_Supporting, PS3_Moderate, PS4_Supporting, PM1_Supporting, PP1_Strong, PP3_Moderate",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::Pathogenic,
        pathogenic_points: 10,
        benign_points: -1,
        total_points: 9,
    },
    ExpectedCase {
        allele: "CA011635",
        panel: "Cardiomyopathy VCEP",
        met: "PM2, PM1, PP3, PS4_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 6,
        benign_points: 0,
        total_points: 6,
    },
    ExpectedCase {
        allele: "CA386951959",
        panel: "Monogenic Diabetes VCEP",
        met: "PVS1, PM2_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 9,
        benign_points: 0,
        total_points: 9,
    },
    ExpectedCase {
        allele: "CA915940530",
        panel: "Platelet Disorders VCEP",
        met: "PM2_Supporting, PP4_Strong, PM3_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 6,
        benign_points: 0,
        total_points: 6,
    },
    ExpectedCase {
        allele: "CA8815129",
        panel: "Lysosomal Diseases VCEP",
        met: "PP4_Moderate, PP3, PM2_Supporting, PM3",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 6,
        benign_points: 0,
        total_points: 6,
    },
    ExpectedCase {
        allele: "CA2695237640",
        panel: "Rett and Angelman-like Disorders VCEP",
        met: "PVS1, PM2_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 9,
        benign_points: 0,
        total_points: 9,
    },
    ExpectedCase {
        allele: "CA2499215129",
        panel: "Congenital Myopathies VCEP",
        met: "PVS1, PM2_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 9,
        benign_points: 0,
        total_points: 9,
    },
    ExpectedCase {
        allele: "CA7511008",
        panel: "Limb Girdle Muscular Dystrophy VCEP",
        met: "PP3, PP4, PM3_Strong",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 6,
        benign_points: 0,
        total_points: 6,
    },
    ExpectedCase {
        allele: "CA397832443",
        panel: "TP53 VCEP",
        met: "PS4, PP1, PP4, PM2_Supporting, BP4",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 7,
        benign_points: -1,
        total_points: 6,
    },
    ExpectedCase {
        // Snapshot row has `-` in the allele column (line 11179 of erepo-2026-11-21.tsv).
        allele: "-",
        panel: "Leber Congenital Amaurosis/early onset Retinal Dystrophy VCEP",
        met: "PM2_Supporting, PVS1",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 9,
        benign_points: 0,
        total_points: 9,
    },
    ExpectedCase {
        allele: "CA91168317",
        panel: "Lysosomal Diseases VCEP",
        met: "PM2_Supporting, PM3_Supporting, PP3_Moderate, PM5_Supporting, PS3_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 6,
        benign_points: 0,
        total_points: 6,
    },
    ExpectedCase {
        allele: "CA16020798",
        panel: "Phenylketonuria VCEP",
        met: "PS3_Supporting, PM5, PP3, PP4, PM2_Supporting, PM3_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 7,
        benign_points: 0,
        total_points: 7,
    },
    ExpectedCase {
        allele: "CA340742522",
        panel: "Leber Congenital Amaurosis/early onset Retinal Dystrophy VCEP",
        met: "PVS1, PM2_Supporting",
        final_class: Class::LikelyPathogenic,
        classic_class: Class::LikelyPathogenic,
        pathogenic_points: 9,
        benign_points: 0,
        total_points: 9,
    },
];

#[test]
fn vus_to_pathogenic_or_likely_pathogenic_cases_match_exact_baseline() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();

    let mut actual: Vec<_> = rows
        .iter()
        .filter(|row| row.class == Class::Vus)
        .filter_map(|row| {
            let applied = parse_met(rules, &row.met).ok()?;
            let assessment = rules.assess_as(&applied, Counting::AsRecorded).ok()?;
            let final_class = assessment.class()?;
            (final_class > Class::Vus).then(|| {
                assert_eq!(assessment.points_class, final_class, "{}", row.allele);
                assert!(!assessment.both_sides_met, "{}: unexpected both_sides_met", row.allele);
                assert!(assessment.conflicts.is_empty(), "{}: unexpected conflicts", row.allele);
                assert!(assessment.combination_overuse.is_empty(), "{}: unexpected overuse", row.allele);
                ExpectedCase {
                    allele: &row.allele,
                    panel: &row.panel,
                    met: &row.met,
                    final_class,
                    classic_class: assessment.classic_class.expect("the table also gives a class"),
                    pathogenic_points: assessment.pathogenic_points,
                    benign_points: assessment.benign_points,
                    total_points: assessment.total_points,
                }
            })
        })
        .collect();

    let mut expected = EXPECTED.to_vec();
    actual.sort();
    expected.sort();
    assert_eq!(actual, expected);
}

#[test]
fn conflicting_supporting_benign_cases_do_not_trigger_both_sides_met() {
    let rules = RuleSet::builtin().unwrap();
    let rows = parse_snapshot(SNAPSHOT).unwrap();

    let mut conflicting_alleles: Vec<String> = Vec::new();
    let mut double_counted_alleles: Vec<String> = Vec::new();

    for expected in EXPECTED {
        let matches: Vec<_> = rows
            .iter()
            .filter(|r| r.allele == expected.allele && r.panel == expected.panel && r.met == expected.met)
            .collect();
        assert_eq!(matches.len(), 1, "expected unique row for ({}, {})", expected.allele, expected.panel);

        let applied = parse_met(rules, &matches[0].met).unwrap();
        let assessment = rules.assess_as(&applied, Counting::AsRecorded).unwrap();
        if assessment.benign_points < 0 {
            assert!(
                assessment.warnings.contains(&Warning::ConflictingEvidence),
                "{}: expected ConflictingEvidence warning",
                expected.allele
            );
            assert!(!assessment.both_sides_met, "{}: single Supporting benign meets no table row", expected.allele);
            conflicting_alleles.push(expected.allele.to_string());
        }
        if assessment.warnings.iter().any(|w| matches!(w, Warning::DoubleCounted { .. })) {
            double_counted_alleles.push(expected.allele.to_string());
        }
    }

    conflicting_alleles.sort();
    assert_eq!(conflicting_alleles, ["CA125340", "CA229334", "CA308126441", "CA397832443"]);
    assert_eq!(double_counted_alleles, ["CA397832443"]);
}
