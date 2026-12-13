use super::{Class, CombinationOveruse, Conflict, Item, NextClass, RuleSetRef, TableRow, Warning};

/// Scoring details can be inspected but cannot be changed by a caller.
///
/// ```compile_fail
/// use classivar_core::{Assessment, Class};
/// fn change(mut result: Assessment) {
///     result.points_class = Class::Pathogenic;
/// }
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Assessment(pub(super) Details);

impl std::ops::Deref for Assessment {
    type Target = Details;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

/// A read-only explanation of a scored assessment.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Details {
    /// The rules that produced this result.
    pub rule_set: RuleSetRef,
    pub items: Vec<Item>,
    /// False until at least one criterion is counted. Without evidence there is
    /// no classification, only a total of zero.
    pub has_evidence: bool,
    pub pathogenic_points: i32,
    /// Negative or zero.
    pub benign_points: i32,
    pub total_points: i32,
    /// What the points alone give. Use `class()` to know whether to show it.
    pub points_class: Class,
    /// The 2015 combining table (with its later additions, see `combining_table`).
    /// None if there is no evidence or the evidence contradicts itself.
    pub classic_class: Option<Class>,
    /// The rows of the 2015 table that the counted evidence meets, strongest
    /// first. Empty when none is met (the table then gives VUS). Unlike
    /// `classic_class`, it is filled even when the evidence contradicts itself.
    pub table_rows: Vec<&'static TableRow>,
    /// Only set when official VUS tier ranges exist in the rule file.
    pub vus_tier: Option<String>,
    /// Criteria that contradict each other. The class is withheld until they are resolved.
    pub conflicts: Vec<Conflict>,
    /// Pairs whose combined points exceed a published limit. The class is withheld
    /// until one is lowered or removed.
    pub combination_overuse: Vec<CombinationOveruse>,
    /// The evidence meets both a pathogenic and a benign rule of the 2015 table. The
    /// 2015 guidance calls that uncertain, while the points would just add it up and
    /// could give a confident class. So the class is withheld: this needs expert judgment.
    pub both_sides_met: bool,
    pub warnings: Vec<Warning>,
    /// How many more points of pathogenic evidence reach the next class up.
    pub to_upgrade: Option<NextClass>,
    /// How many more points of benign evidence reach the next class down.
    pub to_downgrade: Option<NextClass>,
    /// The gene's link to the disease is not established, so a pathogenic class
    /// is shown as VUS (see `gene_limit`). Set by `in_gene_of_uncertain_significance`.
    pub gene_of_uncertain_significance: bool,
    /// The variant is on the BA1 exception list, so a counted BA1 withholds the class
    /// (see `ba1_exception`). Set by `on_ba1_exception_list`.
    pub ba1_exception_listed: bool,
}

impl Assessment {
    fn decision(&self) -> Decision {
        Decision {
            candidate: self.points_class,
            counted: self.has_evidence,
            conflict: !self.conflicts.is_empty(),
            both_sides: self.both_sides_met,
            over_limit: !self.combination_overuse.is_empty(),
            excluded: self.ba1_excluded(),
        }
    }

    /// The final class, including the limit for a doubtful gene link.
    pub fn class(&self) -> Option<Class> {
        self.decision().class(self.gene_of_uncertain_significance)
    }

    /// The class the evidence gives before the gene link is considered.
    pub fn class_before_gene_limit(&self) -> Option<Class> {
        self.decision().class(false)
    }

    /// Do the points and the 2015 table give the same class? None if the 2015 table does not apply.
    pub fn frameworks_agree(&self) -> Option<bool> {
        self.classic_class.map(|c| c == self.points_class)
    }
}

#[derive(Clone, Copy)]
struct Decision {
    candidate: Class,
    counted: bool,
    conflict: bool,
    both_sides: bool,
    over_limit: bool,
    excluded: bool,
}

impl Decision {
    fn class(self, doubtful_gene: bool) -> Option<Class> {
        if !self.counted || self.conflict || self.over_limit || self.excluded {
            return None;
        }
        if self.both_sides && self.candidate != Class::Vus {
            return None;
        }
        Some(if doubtful_gene && self.candidate > Class::Vus { Class::Vus } else { self.candidate })
    }
}

#[cfg(any(test, kani))]
fn verify(candidate: Class, flags: u8) {
    let input = Decision {
        candidate,
        counted: flags & 1 != 0,
        conflict: flags & 2 != 0,
        both_sides: flags & 4 != 0,
        over_limit: flags & 8 != 0,
        excluded: flags & 16 != 0,
    };
    let actual = input.class(flags & 32 != 0);
    // Only evidence alone, or evidence on both sides that already gives VUS, may pass.
    let expected = match flags & 31 {
        1 if flags & 32 != 0 => Some(candidate.min(Class::Vus)),
        1 => Some(candidate),
        5 if candidate == Class::Vus => Some(Class::Vus),
        _ => None,
    };
    assert_eq!(actual, expected);
}

#[test]
fn all_320_class_and_limit_combinations_follow_the_decision_table() {
    use Class::*;
    for candidate in [Benign, LikelyBenign, Vus, LikelyPathogenic, Pathogenic] {
        for flags in 0..64 {
            verify(candidate, flags);
        }
    }
}

#[cfg(kani)]
#[kani::proof]
fn verify_decision() {
    let candidate = match kani::any::<u8>() {
        0 => Class::Benign,
        1 => Class::LikelyBenign,
        2 => Class::Vus,
        3 => Class::LikelyPathogenic,
        _ => Class::Pathogenic,
    };
    verify(candidate, kani::any());
}
