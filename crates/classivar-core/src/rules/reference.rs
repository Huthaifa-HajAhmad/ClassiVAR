//! Which rules made a result: the name a saved case keeps, and how it compares
//! with the rules in use now.

use serde::{Deserialize, Serialize};

/// Names one rule set. Saved results and records carry this, so a result can be
/// matched to the rules that produced it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(deny_unknown_fields)]
pub struct RuleSetRef {
    pub id: String,
    pub version: String,
    /// Fingerprint (SHA-256 hash) of the rule file, the same one reviewers sign.
    /// Two files can carry the same version by mistake; their fingerprints still
    /// differ, also when only a comment changed. Rules written in program code are
    /// not part of it. Absent in cases saved before fingerprints were recorded, and
    /// for rules that were not read from a file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub sha256: Option<String>,
}

/// How the rules a case was saved with compare with the rules in use now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RuleMatch {
    Same,
    /// Same name and version, but no fingerprint to prove the content is the same.
    Unproven,
    /// Same name and version, but the content of the file is different.
    ContentDiffers,
    OtherVersion,
}

impl RuleMatch {
    /// May classes differ from the ones the curator saw?
    pub fn differs(self) -> bool {
        matches!(self, Self::ContentDiffers | Self::OtherVersion)
    }
}

impl RuleSetRef {
    pub fn compare(&self, now: &RuleSetRef) -> RuleMatch {
        if (&self.id, &self.version) != (&now.id, &now.version) {
            return RuleMatch::OtherVersion;
        }
        match (&self.sha256, &now.sha256) {
            (Some(saved), Some(current)) if saved == current => RuleMatch::Same,
            (Some(_), Some(_)) => RuleMatch::ContentDiffers,
            _ => RuleMatch::Unproven,
        }
    }

    /// What to tell the curator about a case saved with these rules. None when they are the same.
    pub fn note(&self, now: &RuleSetRef) -> Option<String> {
        let saved = format!("{} v{}", self.id, self.version);
        match self.compare(now) {
            RuleMatch::Same => None,
            RuleMatch::Unproven => Some(format!(
                "Rule fingerprint unknown: this case names rules {saved}, the version in use, but nothing proves that it was the same copy of the file."
            )),
            RuleMatch::ContentDiffers => Some(format!(
                "This case was saved with rules {saved}. The rule file in use has the same version but is not identical, so classes may differ from what you saw."
            )),
            RuleMatch::OtherVersion => Some(format!(
                "This case was saved with rules {saved} and the rules in use are {} v{}, so classes may differ from what you saw.",
                now.id, now.version
            )),
        }
    }
}
