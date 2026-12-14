//! Re-evaluating a reported variant: what did earlier records use, what do the
//! rules and evidence say today, and what changed?
//!
//! The answer is a candidate, never a decision. The curator reviews the reasons.

use crate::assess::{Applied, AssessError, Assessment, Counting, TodayLimits};
use crate::case::GeneDecision;
use crate::condition::ConditionMatch;
use crate::model::{Class, Strength};
use crate::rules::{RuleSet, RuleSetRef};

/// What one earlier record (a lab, in ClinVar for example) said and used.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Submission {
    pub label: String,
    pub year: crate::ReportDate,
    pub reported_class: Class,
    /// A VUS sub-tier name the record used, if any. Free text, as recorded.
    pub reported_tier: Option<String>,
    /// The rule set the record was made with, if it is known.
    pub rule_set: Option<RuleSetRef>,
    /// Whether the record is about the case's condition (see `Condition::compare`).
    /// A record for a different condition is shown but never compared.
    pub condition: ConditionMatch,
    pub criteria: Vec<Applied>,
}

/// A record, scored again with today's rules.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rescored {
    pub label: String,
    pub year: crate::ReportDate,
    pub reported_class: Class,
    pub reported_tier: Option<String>,
    pub condition: ConditionMatch,
    /// Each record is scored on its own, so one bad record does not hide the others.
    pub assessment: Result<Assessment, AssessError>,
}

/// Does a record's reported class fit its own evidence?
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Consistency {
    /// It matches the class from the points, or from the 2015 combining table.
    Matches,
    /// It matches neither.
    Differs,
    /// There is nothing to compare: the record has no evidence, its evidence
    /// contradicts itself, or it could not be scored.
    NotChecked,
}

impl Rescored {
    pub fn consistency(&self) -> Consistency {
        let Ok(assessment) = &self.assessment else { return Consistency::NotChecked };
        if assessment.class().is_none() {
            return Consistency::NotChecked;
        }
        if self.reported_class == assessment.points_class || Some(self.reported_class) == assessment.classic_class {
            Consistency::Matches
        } else {
            Consistency::Differs
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    /// Today's class equals the compared report's class.
    Holds,
    /// Today's class is higher, and the criteria differ (see the reasons).
    UpgradeCandidate,
    /// Today's class is lower, and the criteria differ (see the reasons).
    DowngradeCandidate,
    /// The classes differ, but the criteria recorded for both are the same. The
    /// cause is not known: the report may have used another method, or its listed
    /// criteria may be incomplete.
    FrameworkDiffers,
    /// The compared report's class does not match the criteria recorded for it, so
    /// comparing with it would mean little. Its lab may have used criteria not listed here.
    RecordInconsistent,
    /// Every record names a different condition than the case, so no record
    /// can be compared with today's class.
    DifferentCondition,
}

/// One difference between the compared report and today, as each one records it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Reason {
    /// Today's evidence applies the criterion; the compared report does not list it.
    Added { code: String, strength: Strength },
    /// The compared report lists the criterion; today's evidence does not apply it.
    Removed { code: String },
    /// Same criterion, different strength chosen.
    StrengthChanged { code: String, from: Strength, to: Strength },
    /// The record used the strength from the 2015 paper, and a later
    /// recommendation changed it. Today's strength follows the current rule.
    RuleChanged { code: String, from: Strength, to: Strength, source: String },
    /// The record was made with another rule set (or another version of it).
    /// Only a caller that supplies `Submission.rule_set` can produce this: the
    /// desktop app does not save a per-record rule set, because for a record from
    /// an outside laboratory the rules it used are usually unknown.
    RuleSetChanged { from: RuleSetRef, to: RuleSetRef },
    /// The record named a VUS sub-tier; today's evidence falls in another one.
    TierChanged { from: String, to: String },
    /// The curator says the gene-disease link is not established, so today's
    /// pathogenic class is shown as VUS (Richards 2015, genes of uncertain significance).
    GeneLinkNotEstablished,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Row {
    pub code: String,
    /// One cell per record, in order, then one for today. None = not used.
    pub cells: Vec<Option<Strength>>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reevaluation {
    pub records: Vec<Rescored>,
    pub today: Result<Assessment, AssessError>,
    pub rows: Vec<Row>,
    /// Index into `records` of the report compared with today, if any. It is the
    /// curator's choice (any report for this condition) or, without a choice, the
    /// one report the dates name as latest. Records for another condition are never
    /// chosen. See `comparison_index`.
    pub latest_index: Option<usize>,
    /// None when there are no records, or when today's evidence cannot be
    /// classified (empty, contradictory, or not scorable).
    pub verdict: Option<Verdict>,
    /// Differences between the compared report and today, as recorded in each.
    pub reasons: Vec<Reason>,
}

/// The report to compare with today. A chosen report wins when it is not for another
/// condition, whatever its date. Without a usable choice, the report is the one the
/// dates name as latest; when they do not settle it, there is none. Nothing is guessed.
///
/// `reports` holds each report's date and condition match, in the case's order.
pub fn comparison_index(reports: &[(crate::ReportDate, ConditionMatch)], chosen: Option<usize>) -> Option<usize> {
    let may_compare = |i: usize| reports.get(i).is_some_and(|(_, c)| *c != ConditionMatch::Different);
    match chosen.filter(|&i| may_compare(i)) {
        Some(i) => Some(i),
        None => match latest_candidates(reports.iter().copied()).as_slice() {
            [i] => Some(*i),
            _ => None,
        },
    }
}

fn strength_in(list: &[Applied], code: &str) -> Option<Strength> {
    list.iter().find(|a| a.code == code).map(|a| a.strength)
}

/// Reports whose known dates and conditions allow them to be the latest.
pub fn latest_candidates(records: impl Iterator<Item = (crate::ReportDate, ConditionMatch)>) -> Vec<usize> {
    let eligible: Vec<_> = records.enumerate().filter(|(_, (_, c))| *c != ConditionMatch::Different).collect();
    eligible
        .iter()
        .filter(|(_, (date, _))| !eligible.iter().any(|(_, (other, _))| other.definitely_after(*date)))
        .map(|(i, _)| *i)
        .collect()
}

impl RuleSet {
    /// Compare the records with today's evidence, taking the gene-disease link as established.
    pub fn reevaluate(&self, submissions: &[Submission], today: &[Applied]) -> Reevaluation {
        self.reevaluate_in(submissions, today, GeneDecision::Established)
    }

    /// Like `reevaluate`, with the curator's answer on the gene-disease link: when
    /// it is not established, today's pathogenic class is shown as VUS.
    pub fn reevaluate_in(&self, submissions: &[Submission], today: &[Applied], gene: GeneDecision) -> Reevaluation {
        let reports = submissions.iter().map(|s| (s.year, s.condition)).collect::<Vec<_>>();
        let compared = comparison_index(&reports, None);
        self.reevaluate_selected(submissions, today, TodayLimits { gene, ..TodayLimits::default() }, compared)
    }

    /// Like `reevaluate_in`, comparing today with the report at `compared` (an index
    /// into `submissions`). A report for another condition is never compared.
    pub fn reevaluate_selected(
        &self,
        submissions: &[Submission],
        today: &[Applied],
        limits: TodayLimits,
        compared: Option<usize>,
    ) -> Reevaluation {
        let latest_index =
            compared.filter(|&i| submissions.get(i).is_some_and(|s| s.condition != ConditionMatch::Different));
        let records: Vec<Rescored> = submissions
            .iter()
            .map(|s| Rescored {
                label: s.label.clone(),
                year: s.year,
                reported_class: s.reported_class,
                reported_tier: s.reported_tier.clone(),
                condition: s.condition,
                // An old record is scored the way it was made, so its own class can be reproduced.
                assessment: self.assess_as(&s.criteria, Counting::AsRecorded),
            })
            .collect();
        // The gene link and the BA1 exception list limit today's class, not a lab's record.
        let today_assessment = self.assess_today(today, limits);
        let rows = self.history_rows(submissions, today);

        let (reasons, verdict) = match latest_index {
            Some(index) => self.compare_with_latest(&submissions[index], &records[index], today, &today_assessment),
            // Records exist, but none is for this condition: nothing to compare.
            None if !submissions.is_empty() && submissions.iter().all(|s| s.condition == ConditionMatch::Different) => {
                (Vec::new(), Some(Verdict::DifferentCondition))
            }
            None => (Vec::new(), None),
        };

        Reevaluation { records, today: today_assessment, rows, latest_index, verdict, reasons }
    }

    /// One row per criterion that any record or today used, in the rule file's
    /// order so the table is stable.
    fn history_rows(&self, submissions: &[Submission], today: &[Applied]) -> Vec<Row> {
        self.criteria
            .iter()
            .filter_map(|c| {
                let mut cells: Vec<Option<Strength>> =
                    submissions.iter().map(|s| strength_in(&s.criteria, &c.code)).collect();
                cells.push(strength_in(today, &c.code));
                cells.iter().any(Option::is_some).then(|| Row { code: c.code.clone(), cells })
            })
            .collect()
    }

    /// What differs between the compared report and today's evidence, and what that
    /// means for the class (`None` when today's evidence has no class to compare).
    fn compare_with_latest(
        &self,
        compared: &Submission,
        rescored: &Rescored,
        today: &[Applied],
        today_assessment: &Result<Assessment, AssessError>,
    ) -> (Vec<Reason>, Option<Verdict>) {
        let mut reasons = self.evidence_reasons(compared, today);
        // Only differences in the criteria, or in the gene-disease link, decide between
        // "the criteria differ" and "the classes differ with the same criteria". The rule-set and tier notes do not.
        let lowered_for_gene = today_assessment.as_ref().is_ok_and(Assessment::lowered_for_gene);
        if lowered_for_gene {
            reasons.push(Reason::GeneLinkNotEstablished);
        }
        let evidence_changed = !reasons.is_empty();
        if let Some(old) = compared.rule_set.as_ref().filter(|old| **old != self.reference()) {
            reasons.push(Reason::RuleSetChanged { from: old.clone(), to: self.reference() });
        }
        if let (Some(from), Ok(today)) = (&compared.reported_tier, today_assessment)
            && let Some(to) = &today.vus_tier
            && from != to
        {
            reasons.push(Reason::TierChanged { from: from.clone(), to: to.clone() });
        }
        let verdict = today_assessment.as_ref().ok().and_then(Assessment::class).map(|today_class| {
            if rescored.consistency() == Consistency::Differs {
                return Verdict::RecordInconsistent;
            }
            match today_class.cmp(&compared.reported_class) {
                std::cmp::Ordering::Equal => Verdict::Holds,
                // No evidence changed, so a different class comes from the method, not from the evidence.
                _ if !evidence_changed => Verdict::FrameworkDiffers,
                std::cmp::Ordering::Greater => Verdict::UpgradeCandidate,
                std::cmp::Ordering::Less => Verdict::DowngradeCandidate,
            }
        });
        (reasons, verdict)
    }

    /// The criteria that differ between the compared report and today's evidence.
    fn evidence_reasons(&self, compared: &Submission, today: &[Applied]) -> Vec<Reason> {
        let mut reasons = Vec::new();
        for c in &self.criteria {
            match (strength_in(&compared.criteria, &c.code), strength_in(today, &c.code)) {
                (None, Some(strength)) => reasons.push(Reason::Added { code: c.code.clone(), strength }),
                (Some(_), None) => reasons.push(Reason::Removed { code: c.code.clone() }),
                (Some(from), Some(to)) if from != to => {
                    let rule_changed = c.original_strength == Some(from) && from != c.strength && to == c.strength;
                    reasons.push(if rule_changed {
                        Reason::RuleChanged {
                            code: c.code.clone(),
                            from,
                            to,
                            source: c.strength_source_id().to_string(),
                        }
                    } else {
                        Reason::StrengthChanged { code: c.code.clone(), from, to }
                    });
                }
                _ => {}
            }
        }
        reasons
    }
}

#[cfg(test)]
mod tests;
