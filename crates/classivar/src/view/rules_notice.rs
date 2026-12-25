//! The notice that a case was saved with other rules. It has no Dismiss button: the classes on
//! screen may differ from the ones the curator saw, and that stays true until the case is
//! saved again with the rules in use.

use super::widgets::notice;
use super::*;

impl Workbench {
    pub(super) fn rules_notice(&self) -> Option<AnyElement> {
        let (opened, now) = (self.opened_rules.as_ref()?, self.rules.reference());
        if !opened.compare(&now).differs() {
            return None;
        }
        let text = opened.note(&now)?;
        let card = notice(text, warning_fill(), warning_ink()).debug_selector(|| "rules-notice".into());
        Some(div().px_4().pb_3().child(card).into_any_element())
    }
}
