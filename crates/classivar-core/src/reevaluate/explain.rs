//! What a comparison with an earlier report says, in words both apps show.

use super::{Reason, Rescored, Verdict};
use crate::assess::Assessment;
use crate::condition::ConditionMatch;
use crate::model::Class;
use crate::rules::{RuleMatch, RuleSet};

/// Why there is no verdict even though every record has a class.
pub fn no_verdict_hint(today: &Assessment, has_records: bool) -> &'static str {
    if !has_records {
        "Add the earlier records, then apply your own evidence to get a verdict."
    } else if today.ba1_excluded() {
        "BA1 is applied to a variant on ClinGen's BA1 exception list, so there is no class to compare. Remove BA1."
    } else if !today.conflicts.is_empty() {
        "Your evidence contradicts itself, so there is no class to compare. Remove one of the pair."
    } else if today.both_sides_met {
        "Your evidence meets a pathogenic rule and a benign rule at the same time. It needs expert judgment, so there is no class to compare."
    } else if !today.combination_overuse.is_empty() {
        "Two of your criteria together exceed a published combined limit. Lower or remove one of them; there is no class to compare."
    } else {
        "Apply your evidence to get a verdict."
    }
}

/// The compared report as the card names it: its label and its date.
pub fn report_name(report: &Rescored) -> String {
    format!("{}, {}", report.label, report.year)
}

/// One difference, worded as recorded here (today) and there (the compared report).
/// It never says why the two differ: the lab may have used criteria that are not listed.
pub fn reason_text(reason: &Reason, there: &str, rules: &RuleSet) -> String {
    let citation_of = |id: &str| rules.source(id).map_or(id.to_string(), |s| s.citation.clone());
    match reason {
        Reason::Added { code, strength } => format!("{code} · Today {} · No entry for {there} in the reconstruction.", strength.label()),
        Reason::Removed { code } => format!("{code} · Entered for {there} · Not applied today."),
        Reason::StrengthChanged { code, from, to } => {
            format!("{code} · Today {} · {there} reconstruction {}.", to.label(), from.label())
        }
        Reason::RuleChanged { code, from, to, source } => format!(
            "{code} · {there} reconstruction {} · Current rule {} · {}",
            from.label(),
            to.label(),
            citation_of(source)
        ),
        Reason::RuleSetChanged { from, to } if from.compare(to) == RuleMatch::ContentDiffers => format!(
            "{there} was made with rules {} v{}. The rule file here has the same version but is not identical.",
            from.id, from.version
        ),
        Reason::RuleSetChanged { from, to } => {
            format!("{there} was made with rules {} v{}. Here the rules are {} v{}.", from.id, from.version, to.id, to.version)
        }
        Reason::TierChanged { from, to } => format!("{there} named {from}. Here the evidence falls in {to}."),
        Reason::GeneLinkNotEstablished => "You marked the gene-disease link as not established, so today's pathogenic class is shown as VUS (Richards 2015: variants in a gene of uncertain significance are classified as uncertain).".to_string(),
    }
}

/// The note for a compared report whose condition is not confirmed as the case's.
/// Such a report is still compared, so the curator must check it.
pub fn condition_caution(report: &Rescored) -> Option<String> {
    (report.condition == ConditionMatch::Unknown)
        .then(|| format!("The disease match for {} is not confirmed.", report_name(report)))
}

/// The symbol and the headline of a verdict.
pub fn verdict_title(verdict: Verdict) -> (&'static str, &'static str) {
    match verdict {
        Verdict::Holds => ("=", "Same class as the compared report"),
        Verdict::UpgradeCandidate => ("↑", "Higher class today"),
        Verdict::DowngradeCandidate => ("↓", "Lower class today"),
        Verdict::FrameworkDiffers => ("≠", "Different class, same criteria as recorded"),
        Verdict::RecordInconsistent => ("?", "Reconstruction differs from the reported class"),
        Verdict::DifferentCondition => ("≠", "The records are for other conditions"),
    }
}

/// The sentence under the headline: what the compared report recorded and what today's evidence gives.
pub fn verdict_detail(verdict: Verdict, compared: &Rescored, today: &Assessment, today_class: Class) -> String {
    let summary = format!(
        "{} reported {}{}.",
        report_name(compared),
        compared.reported_class.label(),
        compared.reported_tier.as_deref().map(|t| format!(" ({t})")).unwrap_or_default()
    );
    match verdict {
        Verdict::Holds => {
            format!("{summary} Today's evidence gives {} points: {}.", today.total_points, today_class.label())
        }
        Verdict::UpgradeCandidate | Verdict::DowngradeCandidate => format!(
            "{summary} Today's evidence gives {} points: {}. The cause of the difference is unknown.",
            today.total_points,
            today_class.label()
        ),
        Verdict::FrameworkDiffers => format!(
            "{summary} The criteria recorded for both are the same, but today's evidence scores {} ({} points). ClassiVAR cannot tell why the classes differ.",
            today_class.label(),
            today.total_points
        ),
        Verdict::DifferentCondition => {
            format!("{summary} Records for other conditions are shown but not compared.")
        }
        Verdict::RecordInconsistent => {
            let own = compared.assessment.as_ref().ok();
            format!(
                "{summary} The reconstruction gives {} by points and {} by the 2015 table. The report may be incomplete.",
                own.map_or("?", |a| a.points_class.label()),
                own.and_then(|a| a.classic_class).map_or("not defined", Class::label),
            )
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Counting, ReportDate, Strength};

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    fn compared(condition: ConditionMatch) -> Rescored {
        let assessment = rules().assess_as(&[], Counting::AsRecorded).expect("no criteria is valid");
        Rescored {
            label: "Lab A".into(),
            year: ReportDate::year(2019),
            reported_class: Class::LikelyPathogenic,
            reported_tier: None,
            condition,
            assessment: Ok(assessment),
        }
    }

    #[test]
    fn differences_are_worded_as_recorded_here_and_there() {
        let there = "Lab A, 2019";
        let added = Reason::Added { code: "PM5".into(), strength: Strength::Moderate };
        assert_eq!(
            reason_text(&added, there, rules()),
            "PM5 · Today Moderate · No entry for Lab A, 2019 in the reconstruction."
        );
        let removed = Reason::Removed { code: "PS3".into() };
        assert_eq!(reason_text(&removed, there, rules()), "PS3 · Entered for Lab A, 2019 · Not applied today.");
        let changed =
            Reason::StrengthChanged { code: "PP3".into(), from: Strength::Supporting, to: Strength::Moderate };
        assert_eq!(
            reason_text(&changed, there, rules()),
            "PP3 · Today Moderate · Lab A, 2019 reconstruction Supporting."
        );
    }

    #[test]
    fn a_class_difference_with_the_same_criteria_names_no_cause() {
        let report = compared(ConditionMatch::Same);
        let today = report.assessment.clone().expect("scored");
        let detail = verdict_detail(Verdict::FrameworkDiffers, &report, &today, Class::Pathogenic);
        assert!(detail.contains("ClassiVAR cannot tell why the classes differ"), "{detail}");
        assert!(!detail.contains("new evidence"), "{detail}");
    }

    #[test]
    fn only_an_unconfirmed_condition_gets_a_caution() {
        assert!(condition_caution(&compared(ConditionMatch::Unknown)).is_some_and(|t| t.contains("not confirmed")));
        assert_eq!(condition_caution(&compared(ConditionMatch::Same)), None);
    }
}
