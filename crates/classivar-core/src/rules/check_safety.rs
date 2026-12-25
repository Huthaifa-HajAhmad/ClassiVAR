//! The load-time checks of the double-counting pairs and the described safety rules.

use std::collections::HashSet;

use super::check::needs_source;
use super::{DoubleCountedPair, RuleError, RuleSet, SafetyRuleId};

impl RuleSet {
    pub(super) fn check_double_counted_pairs(&self, known: &HashSet<&str>) -> Result<(), RuleError> {
        let same =
            |x: &DoubleCountedPair, y: &DoubleCountedPair| (x.a == y.a && x.b == y.b) || (x.a == y.b && x.b == y.a);
        for (i, pair) in self.double_counted_pairs.iter().enumerate() {
            let name = format!("{}/{}", pair.a, pair.b);
            let exists = [&pair.a, &pair.b].into_iter().all(|code| self.criterion(code).is_some());
            let repeated = self.double_counted_pairs[..i].iter().any(|other| same(other, pair));
            if pair.a == pair.b || !exists || repeated || pair.reason.trim().is_empty() {
                return Err(RuleError::BadDoubleCountedPair(name));
            }
            needs_source(known, name, &pair.source)?;
        }
        Ok(())
    }

    /// The file must describe exactly the rules the program applies, or a reviewer
    /// would sign an incomplete list.
    pub(super) fn check_safety_rules(&self, known: &HashSet<&str>) -> Result<(), RuleError> {
        for id in SafetyRuleId::ALL {
            let bad = |problem| Err(RuleError::BadSafetyRule { id: id.name(), problem });
            let mut described = self.safety_rules.iter().filter(|rule| rule.id == id);
            let Some(rule) = described.next() else {
                return bad("the file does not describe it");
            };
            if described.next().is_some() {
                return bad("it is described twice");
            }
            if rule.text.trim().is_empty() {
                return bad("its text is empty");
            }
            needs_source(known, format!("safety rule {}", id.name()), &rule.source)?;
        }
        Ok(())
    }
}
