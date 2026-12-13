//! Scoring expert-panel classifications from the ClinGen Evidence Repository
//! (ERepo) with this engine, to measure how often it reaches the panel's class
//! from the panel's own criteria.
//!
//! Each row gives the criteria a ClinGen expert panel marked as met, with their
//! strengths ("PM2_Supporting", "PM3_Very Strong", or a bare code at its 2015
//! strength), and the panel's class. Rows are scored as recorded (no strength
//! caps, no guide answers, PP5/BP6 counted), as an earlier record is. A
//! difference is expected where a panel used its own gene-specific rules or the
//! 2015 table instead of points; the report counts both.

use crate::assess::{Applied, Counting};
use crate::model::{Class, Strength};
use crate::rules::RuleSet;

/// One expert-panel classification, as kept in the snapshot.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PanelClassification {
    pub allele: String,
    pub panel: String,
    pub class: Class,
    /// The met criteria as the repository writes them, comma-separated.
    pub met: String,
}

/// What the engine made of one row.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    /// The points give the panel's class.
    PointsAgree,
    /// The points differ, but the 2015 table gives the panel's class.
    TableAgrees,
    /// The engine withholds a class (contradiction, both sides, combined limit).
    Withheld,
    /// Neither the points nor the table give the panel's class.
    Differs,
    /// The panel met no criterion. ClassiVAR gives no class without evidence;
    /// the panel calls this VUS. Not a disagreement about the evidence.
    NoEvidence,
    /// A code or strength this rule file cannot read.
    Unreadable,
}

/// Independent outcome flags for one row scored with evidence.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScoredRow {
    /// Engine final class (`assessment.class()`) equals the panel's class.
    pub final_agrees: bool,
    /// Alternative 2015 combining table (`assessment.classic_class`) equals the panel's class.
    pub table_agrees: bool,
    /// Engine withheld its final class (`assessment.class().is_none()`).
    pub withheld: bool,
    /// Combined outcome bucket.
    pub outcome: Outcome,
}

/// Full evaluation of one row, separating scorable rows from empty or unreadable ones.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Evaluation {
    Scored(ScoredRow),
    NoEvidence,
    Unreadable,
}

/// Aggregate counts across a snapshot, with explicit denominators.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Summary {
    /// All rows in the snapshot.
    pub total_rows: usize,
    /// Rows where the panel met no criterion.
    pub no_evidence: usize,
    /// Rows with met criteria that the rules could not parse or score.
    pub unreadable: usize,
    /// Rows where the panel met at least one criterion (`total_rows - no_evidence`).
    pub with_evidence: usize,
    /// Rows with evidence that the rules could score (`with_evidence - unreadable`).
    pub scorable: usize,
    /// Rows where the engine's final class matches the panel's class.
    pub final_agrees: usize,
    /// Rows where the alternative 2015 combining table matches the panel's class.
    pub table_agrees: usize,
    /// Rows where the engine withheld its final class (`assessment.class().is_none()`).
    pub withheld: usize,
    /// Withheld rows where the 2015 combining table matches the panel's class.
    pub withheld_table_agrees: usize,
    /// Withheld rows where neither final class nor 2015 table matches (`Outcome::Withheld`).
    pub withheld_residual: usize,
    /// Combined bucket: final class matches (`Outcome::PointsAgree`).
    pub points_agree: usize,
    /// Combined bucket: final class differs or is withheld, but 2015 table matches (`Outcome::TableAgrees`).
    pub table_only_agree: usize,
    /// Combined agreement (`points_agree + table_only_agree`).
    pub combined_agree: usize,
    /// Neither final class nor 2015 table matches, and engine did not withhold (`Outcome::Differs`).
    pub differs: usize,
}

/// Read a class as the repository writes it.
pub fn class_of(text: &str) -> Option<Class> {
    match text.trim().to_ascii_lowercase().as_str() {
        "pathogenic" => Some(Class::Pathogenic),
        "likely pathogenic" => Some(Class::LikelyPathogenic),
        "uncertain significance" => Some(Class::Vus),
        "likely benign" => Some(Class::LikelyBenign),
        "benign" => Some(Class::Benign),
        _ => None,
    }
}

fn strength_of(suffix: &str) -> Option<Strength> {
    match suffix.trim().to_ascii_lowercase().replace([' ', '-'], "").as_str() {
        "supporting" => Some(Strength::Supporting),
        "moderate" => Some(Strength::Moderate),
        "strong" => Some(Strength::Strong),
        "verystrong" => Some(Strength::VeryStrong),
        "standalone" => Some(Strength::StandAlone),
        _ => None,
    }
}

/// The repository's met codes as applied criteria. A bare code takes the
/// strength the 2015 paper gave it (an expert panel writes PM2_Supporting when it
/// means Supporting). Errors name the code that could not be read.
pub fn parse_met(rules: &RuleSet, met: &str) -> Result<Vec<Applied>, String> {
    let mut applied: Vec<Applied> = Vec::new();
    for token in met.split(',').map(str::trim).filter(|t| !t.is_empty()) {
        let (code, suffix) = token.split_once('_').unwrap_or((token, ""));
        let criterion = rules.criterion(code).ok_or_else(|| format!("unknown code {token}"))?;
        let strength = if suffix.is_empty() {
            criterion.original_strength.unwrap_or(criterion.strength)
        } else {
            strength_of(suffix).ok_or_else(|| format!("unknown strength {token}"))?
        };
        if applied.iter().any(|a| a.code == code) {
            return Err(format!("{code} twice"));
        }
        applied.push(Applied::new(code, strength));
    }
    Ok(applied)
}

/// Score one row and return both independent flags and the combined outcome.
pub fn evaluate(rules: &RuleSet, row: &PanelClassification) -> Evaluation {
    let Ok(applied) = parse_met(rules, &row.met) else { return Evaluation::Unreadable };
    if applied.is_empty() {
        return Evaluation::NoEvidence;
    }
    let Ok(assessment) = rules.assess_as(&applied, Counting::AsRecorded) else { return Evaluation::Unreadable };
    let final_class = assessment.class();
    let final_agrees = final_class == Some(row.class);
    let table_agrees = assessment.classic_class == Some(row.class);
    let withheld = final_class.is_none();
    let outcome = if final_agrees {
        Outcome::PointsAgree
    } else if table_agrees {
        Outcome::TableAgrees
    } else if withheld {
        Outcome::Withheld
    } else {
        Outcome::Differs
    };
    Evaluation::Scored(ScoredRow { final_agrees, table_agrees, withheld, outcome })
}

/// Score one row and say how it compares with the panel's class.
pub fn outcome(rules: &RuleSet, row: &PanelClassification) -> Outcome {
    match evaluate(rules, row) {
        Evaluation::Scored(scored) => scored.outcome,
        Evaluation::NoEvidence => Outcome::NoEvidence,
        Evaluation::Unreadable => Outcome::Unreadable,
    }
}

/// Summarize independent and combined agreement across a list of panel rows.
pub fn summarize(rules: &RuleSet, rows: &[PanelClassification]) -> Summary {
    let mut s = Summary { total_rows: rows.len(), ..Summary::default() };
    for row in rows {
        match evaluate(rules, row) {
            Evaluation::NoEvidence => s.no_evidence += 1,
            Evaluation::Unreadable => s.unreadable += 1,
            Evaluation::Scored(scored) => {
                s.scorable += 1;
                if scored.final_agrees {
                    s.final_agrees += 1;
                }
                if scored.table_agrees {
                    s.table_agrees += 1;
                }
                if scored.withheld {
                    s.withheld += 1;
                    if scored.table_agrees {
                        s.withheld_table_agrees += 1;
                    } else {
                        s.withheld_residual += 1;
                    }
                }
                match scored.outcome {
                    Outcome::PointsAgree => s.points_agree += 1,
                    Outcome::TableAgrees => s.table_only_agree += 1,
                    Outcome::Differs => s.differs += 1,
                    Outcome::Withheld | Outcome::NoEvidence | Outcome::Unreadable => {}
                }
            }
        }
    }
    s.with_evidence = s.total_rows - s.no_evidence;
    s.combined_agree = s.points_agree + s.table_only_agree;
    s
}

/// Read the snapshot: a header line, then `allele <TAB> panel <TAB> class <TAB> met`.
pub fn parse_snapshot(text: &str) -> Result<Vec<PanelClassification>, String> {
    text.lines()
        .skip(1)
        .filter(|line| !line.trim().is_empty())
        .enumerate()
        .map(|(i, line)| {
            let fields: Vec<&str> = line.split('\t').collect();
            let [allele, panel, class, met] = fields.as_slice() else {
                return Err(format!("line {}: expected 4 fields", i + 2));
            };
            let class = class_of(class).ok_or_else(|| format!("line {}: unknown class {class}", i + 2))?;
            Ok(PanelClassification {
                allele: allele.to_string(),
                panel: panel.to_string(),
                class,
                met: met.to_string(),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    fn row(class: Class, met: &str) -> PanelClassification {
        PanelClassification { allele: "CA1".into(), panel: "test".into(), class, met: met.into() }
    }

    #[test]
    fn codes_are_read_with_their_suffix_or_their_2015_strength() {
        let applied = parse_met(rules(), "PVS1, PM2, PM3_Very Strong, BA1_Stand Alone, PP4_Moderate").unwrap();
        let strengths: Vec<_> = applied.iter().map(|a| (a.code.as_str(), a.strength)).collect();
        assert_eq!(
            strengths,
            [
                ("PVS1", Strength::VeryStrong),
                ("PM2", Strength::Moderate),
                ("PM3", Strength::VeryStrong),
                ("BA1", Strength::StandAlone),
                ("PP4", Strength::Moderate)
            ]
        );
        assert!(parse_met(rules(), "PX9").unwrap_err().contains("PX9"));
        assert!(parse_met(rules(), "PM2_Huge").is_err());
        assert!(parse_met(rules(), "PM2, PM2_Supporting").is_err());
        assert_eq!(parse_met(rules(), "").unwrap(), vec![]);
    }

    #[test]
    fn each_row_is_sorted_into_one_outcome() {
        assert_eq!(outcome(rules(), &row(Class::LikelyPathogenic, "PVS1, PM2_Supporting")), Outcome::PointsAgree);
        // PVS1 alone: points say LP (8), the 2015 table says VUS.
        assert_eq!(outcome(rules(), &row(Class::Vus, "PVS1")), Outcome::TableAgrees);
        assert_eq!(outcome(rules(), &row(Class::Vus, "PP3, BP4")), Outcome::Withheld);
        assert_eq!(outcome(rules(), &row(Class::Benign, "PVS1, PS3")), Outcome::Differs);
        assert_eq!(outcome(rules(), &row(Class::Benign, "PX9")), Outcome::Unreadable);
        // A panel's VUS with nothing met: ClassiVAR gives no class without evidence.
        assert_eq!(outcome(rules(), &row(Class::Vus, "")), Outcome::NoEvidence);
    }

    #[test]
    fn independent_metrics_track_withholding_even_when_the_2015_table_agrees() {
        assert_eq!(
            evaluate(rules(), &row(Class::LikelyPathogenic, "PVS1, PM2_Supporting")),
            Evaluation::Scored(ScoredRow {
                final_agrees: true,
                table_agrees: true,
                withheld: false,
                outcome: Outcome::PointsAgree,
            })
        );
        assert_eq!(
            evaluate(rules(), &row(Class::Vus, "PVS1")),
            Evaluation::Scored(ScoredRow {
                final_agrees: false,
                table_agrees: true,
                withheld: false,
                outcome: Outcome::TableAgrees,
            })
        );
        // Both sides of the 2015 table met: engine withholds final class, 2015 table says VUS.
        assert_eq!(
            evaluate(rules(), &row(Class::Vus, "PVS1, PM3_Very Strong, BS1, BS2")),
            Evaluation::Scored(ScoredRow {
                final_agrees: false,
                table_agrees: true,
                withheld: true,
                outcome: Outcome::TableAgrees,
            })
        );
        assert_eq!(
            evaluate(rules(), &row(Class::Vus, "PP3, BP4")),
            Evaluation::Scored(ScoredRow {
                final_agrees: false,
                table_agrees: false,
                withheld: true,
                outcome: Outcome::Withheld,
            })
        );
        assert_eq!(evaluate(rules(), &row(Class::Benign, "PX9")), Evaluation::Unreadable);
        assert_eq!(evaluate(rules(), &row(Class::Vus, "")), Evaluation::NoEvidence);
    }

    #[test]
    fn summary_separates_denominators_and_withholding_breakdown() {
        let rows = vec![
            row(Class::LikelyPathogenic, "PVS1, PM2_Supporting"),
            row(Class::Vus, "PVS1"),
            row(Class::Vus, "PVS1, PM3_Very Strong, BS1, BS2"),
            row(Class::Vus, "PP3, BP4"),
            row(Class::Benign, "PVS1, PS3"),
            row(Class::Benign, "PX9"),
            row(Class::Vus, ""),
        ];
        let summary = summarize(rules(), &rows);
        assert_eq!(summary.total_rows, 7);
        assert_eq!(summary.no_evidence, 1);
        assert_eq!(summary.unreadable, 1);
        assert_eq!(summary.with_evidence, 6);
        assert_eq!(summary.scorable, 5);
        assert_eq!(summary.final_agrees, 1);
        assert_eq!(summary.table_agrees, 3);
        assert_eq!(summary.withheld, 2);
        assert_eq!(summary.withheld_table_agrees, 1);
        assert_eq!(summary.withheld_residual, 1);
        assert_eq!(summary.points_agree, 1);
        assert_eq!(summary.table_only_agree, 2);
        assert_eq!(summary.combined_agree, 3);
        assert_eq!(summary.differs, 1);
    }

    #[test]
    fn the_snapshot_reads_four_columns_and_names_a_bad_line() {
        let text = "allele\tpanel\tclass\tmet\nCA1\tPAH\tPathogenic\tPVS1, PM2\n";
        assert_eq!(parse_snapshot(text).unwrap()[0].class, Class::Pathogenic);
        assert!(parse_snapshot("h\nCA1\tPAH\tMaybe\tPVS1\n").unwrap_err().contains("line 2"));
        assert!(parse_snapshot("h\nCA1\tPAH\n").unwrap_err().contains("4 fields"));
    }
}
