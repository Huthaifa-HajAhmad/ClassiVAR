//! Which earlier report today's class is compared with.

use crate::condition::ConditionMatch;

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

/// Reports whose known dates and conditions allow them to be the latest.
pub fn latest_candidates(records: impl Iterator<Item = (crate::ReportDate, ConditionMatch)>) -> Vec<usize> {
    let eligible: Vec<_> = records.enumerate().filter(|(_, (_, c))| *c != ConditionMatch::Different).collect();
    eligible
        .iter()
        .filter(|(_, (date, _))| !eligible.iter().any(|(_, (other, _))| other.definitely_after(*date)))
        .map(|(i, _)| *i)
        .collect()
}
