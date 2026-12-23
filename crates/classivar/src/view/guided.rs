//! Guided review: the rule file's steps, one question at a time, on the same
//! evidence and review decisions as the free list. Nothing here counts evidence;
//! it only moves between steps and records "does not apply" or "deferred".

use classivar_core::case::{ReviewDecision, ReviewState};

use super::{Choice, Editing, Workbench, point, px};

/// The words for a criterion's review state, as the row and the cells name it.
pub(super) fn state_words(state: ReviewState) -> &'static str {
    match state {
        ReviewState::Applied => "Applied",
        ReviewState::DoesNotApply => "Does not apply",
        ReviewState::Deferred => "Deferred",
        ReviewState::NotYetReviewed => "Not yet reviewed",
        ReviewState::ReferenceOnly => "Reference only",
    }
}

impl Workbench {
    /// Start the guided review at its first step, from the welcome screen.
    pub(super) fn start_guided(&mut self) {
        self.set_mode(super::Mode::NewVariant);
        self.guided = self.rules.path.as_ref().map(|_| 0);
    }

    /// Switch between the guided steps and the free list. Both edit the same evidence.
    pub(super) fn set_guided(&mut self, on: bool) {
        self.close_pages();
        self.editing = Editing::Today;
        self.guided = if on { self.rules.path.as_ref().map(|_| self.guided.unwrap_or(0)) } else { None };
    }

    /// Open step `index` of the path; an index past either end is ignored.
    pub(super) fn go_to_step(&mut self, index: usize) {
        if self.rules.path.as_ref().is_some_and(|path| index < path.len()) {
            self.close_pages();
            self.guided = Some(index);
            self.handles.criteria_scroll.set_offset(point(px(0.), px(0.)));
        }
    }

    /// Record a decision about a criterion, or clear it with `None`. A decision takes the
    /// criterion off today's evidence: "does not apply" and "applied" cannot both hold.
    pub(super) fn decide(&mut self, code: &str, decision: Option<ReviewDecision>) {
        self.remove_criterion(code);
        self.kept.remove(code);
        match decision {
            Some(decision) => self.review.decisions.insert(code.to_string(), decision),
            None => self.review.decisions.remove(code),
        };
    }

    /// Record or clear an answer to an optional context fact. Facts add hints only
    /// and never count as evidence.
    pub(super) fn set_fact(&mut self, id: &str, answer: Option<String>) {
        match answer {
            Some(answer) => self.review.facts.insert(id.to_string(), answer),
            None => self.review.facts.remove(id),
        };
    }

    /// The labelled replacement: take every contradicting `rival` off today's evidence
    /// and apply the reading. Replaced rivals return to "not yet reviewed"; nothing else changes.
    pub(super) fn replace_with_reading(
        &mut self,
        rivals: &[&str],
        reading: &classivar_core::EvidenceReading,
        reason: String,
    ) {
        for rival in rivals {
            self.remove_criterion(rival);
            self.review.decisions.remove(*rival);
        }
        self.kept.remove(reading.code);
        self.apply_reading(reading, reason);
    }

    /// Keep the applied criterion (or criteria) and set the helper's contradicting proposal aside.
    pub(super) fn keep_rival(&mut self, proposal: &str) {
        self.kept.insert(proposal.to_string());
    }

    /// Show a previously set-aside contradicting helper proposal again.
    pub(super) fn reconsider_proposal(&mut self, proposal: &str) {
        self.kept.remove(proposal);
    }

    /// A "Keep" stands while a criterion applied today still contradicts the kept
    /// proposal. Once none does, the plain Apply button returns.
    pub(super) fn drop_settled_keeps(&mut self) {
        let (rules, today) = (self.rules, &self.today);
        self.kept.retain(|proposal| !rules.rivals(|code| today.contains_key(code), proposal).is_empty());
    }

    /// Count a criterion on today's evidence. Counting answers its review, so a "does
    /// not apply" or "deferred" decision for it ends here. Every way of adding today's
    /// evidence goes through this, which keeps the screen and the saved file in step.
    pub(super) fn count_today(&mut self, code: String, choice: Choice) {
        self.preview = false;
        self.kept.remove(&code);
        self.review.decisions.remove(&code);
        self.today.insert(code, choice);
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::case::ReviewState;

    use super::state_words;

    #[test]
    fn every_state_has_its_own_words() {
        use ReviewState::*;
        let words: Vec<&str> =
            [Applied, DoesNotApply, Deferred, NotYetReviewed, ReferenceOnly].into_iter().map(state_words).collect();
        assert_eq!(words, ["Applied", "Does not apply", "Deferred", "Not yet reviewed", "Reference only"]);
    }
}
