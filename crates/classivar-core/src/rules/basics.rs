//! The small, plain parts of a rule file: who made it, its sources, the points
//! and the class limits.

use serde::Deserialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
#[serde(rename_all = "snake_case")]
pub enum ReviewStatus {
    Unverified,
    Reviewed,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Meta {
    pub id: String,
    pub name: String,
    pub version: String,
    pub status: ReviewStatus,
    pub note: String,
    /// Required when `status` is `reviewed`: who checked the file.
    pub reviewed_by: Option<String>,
    /// Required when `status` is `reviewed`: the date of the review, `YYYY-MM-DD`.
    pub reviewed_on: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Source {
    pub id: String,
    pub citation: String,
    pub doi: Option<String>,
    pub url: Option<String>,
}

/// Points per strength (always positive; the sign comes from the direction).
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Points {
    pub supporting: i32,
    pub moderate: i32,
    pub strong: i32,
    pub very_strong: i32,
    pub stand_alone: i32,
}

/// The lowest total that still gives each class. Below `likely_benign` is Benign.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ClassMinPoints {
    pub pathogenic: i32,
    pub likely_pathogenic: i32,
    pub vus: i32,
    pub likely_benign: i32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VusTier {
    pub name: String,
    pub description: String,
    pub source: String,
    /// Lowest total for this tier. Empty until official ranges are published.
    pub min_points: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExclusivePair {
    /// Keep the original counts of earlier records when a new restriction is added.
    #[serde(default)]
    pub current_only: bool,
    pub a: String,
    pub b: String,
    pub reason: String,
    pub source: String,
}

/// A limit on two criteria used together. ClinGen's 2024 phenotype and
/// co-segregation guidance caps the pair at 5 points, so two Strong answers are
/// not allowed even though each is allowed alone.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CombinationCap {
    pub a: String,
    pub b: String,
    /// The most the two may add up to, in this program's points.
    pub max_points: i32,
    pub reason: String,
    pub source: String,
}

/// Two criteria that may count one observation twice. Both still count; the curator gets a note.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DoubleCountedPair {
    pub a: String,
    pub b: String,
    /// What to tell the curator.
    pub reason: String,
    pub source: String,
    /// True when the caution is this program's own and the source does not state it.
    #[serde(default)]
    pub program_choice: bool,
}

/// A rule about when a class is lowered, fixed or not shown. The program code applies
/// it; the rule file only describes it, so a reviewer can sign it and no rule file can
/// switch it off.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SafetyRule {
    pub id: SafetyRuleId,
    pub text: String,
    pub source: String,
    /// True when the rule goes further than its source.
    #[serde(default)]
    pub program_choice: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SafetyRuleId {
    /// See `assess/gene_limit.rs`.
    DoubtfulGeneLink,
    /// See `assess/ba1_exception.rs`.
    Ba1Exception,
    /// The next three: see `RuleSet::assess_as`.
    StandAloneBenign,
    StandAloneBenignConflict,
    BothSidesMet,
}

impl SafetyRuleId {
    pub const ALL: [Self; 5] = [
        Self::DoubtfulGeneLink,
        Self::Ba1Exception,
        Self::StandAloneBenign,
        Self::StandAloneBenignConflict,
        Self::BothSidesMet,
    ];

    /// The id as the rule file writes it.
    pub fn name(self) -> &'static str {
        match self {
            Self::DoubtfulGeneLink => "doubtful_gene_link",
            Self::Ba1Exception => "ba1_exception",
            Self::StandAloneBenign => "stand_alone_benign",
            Self::StandAloneBenignConflict => "stand_alone_benign_conflict",
            Self::BothSidesMet => "both_sides_met",
        }
    }
}
