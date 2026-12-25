//! The one prediction tool of a case, and which found scores wait for it.

use classivar_sources::{Finding, Measure};

use super::helper_state::clear_box;
use super::*;

impl Workbench {
    /// The tool saved in the case. None when none is chosen or the loaded rules have no limits for it.
    pub(super) fn chosen_prediction_tool(&self) -> Option<&'static classivar_core::Predictor> {
        self.rules.predictor(self.review.prediction_tool.as_deref()?)
    }

    /// A score stays hidden until one tool is chosen: seeing all scores first invites picking
    /// the tool that fits. Rules without prediction tools leave nothing to choose.
    pub(super) fn hides_score(&self, finding: &Finding) -> bool {
        matches!(finding.measure, Some(Measure::Score { .. }))
            && !self.rules.predictors.is_empty()
            && self.chosen_prediction_tool().is_none()
    }

    /// Save the one prediction tool this case uses. Another tool has its own scale and its
    /// own condition, so the typed score and the confirmation do not carry over.
    pub(super) fn choose_prediction_tool(&mut self, id: &str, window: &mut Window, cx: &mut Context<Self>) {
        if self.review.prediction_tool.as_deref() != Some(id) {
            self.review.prediction_tool = Some(id.to_string());
            self.helpers.predictor.eligible = false;
            clear_box(&self.helpers.predictor.input, window, cx);
        }
        cx.notify();
    }
}
