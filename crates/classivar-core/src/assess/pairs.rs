//! Criteria that are used together: the pairs that contradict each other, the
//! pairs with a combined limit, and the pairs that may count one observation twice.

use std::collections::HashSet;

use crate::rules::RuleSet;

use super::{CombinationOveruse, Conflict, Counting, Item, Warning};

impl RuleSet {
    /// A note for each double-counted pair of which both criteria count.
    pub(super) fn double_counting_warnings(&self, items: &[Item]) -> Vec<Warning> {
        let counted = |code: &str| items.iter().any(|i| i.counted && i.code == code);
        self.double_counted_pairs
            .iter()
            .filter(|pair| counted(&pair.a) && counted(&pair.b))
            .map(|pair| Warning::DoubleCounted { a: pair.a.clone(), b: pair.b.clone(), reason: pair.reason.clone() })
            .collect()
    }

    /// The exclusive pairs of which the curator applied both criteria.
    pub(super) fn conflicts_among(&self, applied: &HashSet<&str>, counting: Counting) -> Vec<Conflict> {
        self.exclusive_pairs
            .iter()
            .filter(|pair| !pair.current_only || counting == Counting::Current)
            .filter(|pair| applied.contains(pair.a.as_str()) && applied.contains(pair.b.as_str()))
            .map(|pair| Conflict { a: pair.a.clone(), b: pair.b.clone(), reason: pair.reason.clone() })
            .collect()
    }

    /// The capped pairs whose counted points together go over the limit.
    pub(super) fn combination_overuse(&self, items: &[Item]) -> Vec<CombinationOveruse> {
        self.combination_caps
            .iter()
            .filter_map(|cap| {
                let a = items.iter().find(|i| i.counted && i.code == cap.a)?;
                let b = items.iter().find(|i| i.counted && i.code == cap.b)?;
                let points = a.points.abs() + b.points.abs();
                (points > cap.max_points).then(|| CombinationOveruse {
                    a: cap.a.clone(),
                    b: cap.b.clone(),
                    points,
                    max_points: cap.max_points,
                    reason: cap.reason.clone(),
                })
            })
            .collect()
    }
}
