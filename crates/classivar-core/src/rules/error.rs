//! What can be wrong with a rule file, in words for the person who wrote it.

use super::MAX_POINTS;

#[derive(Debug, thiserror::Error)]
pub enum RuleError {
    #[error("guided review path: {0}")]
    BadPath(String),
    #[error("double-counted pair {0}: it needs two different criteria that exist, a reason, and to appear once")]
    BadDoubleCountedPair(String),
    #[error("{kind} {id}: {problem}")]
    BadProgramRule { kind: &'static str, id: &'static str, problem: &'static str },
    #[error("the 2015 combining table: {0}")]
    BadCombiningTable(String),
    #[error("could not read the rule file: {0}")]
    Parse(#[from] toml::de::Error),
    #[error("criterion {0} appears twice")]
    DuplicateCode(String),
    #[error("{item} cites source '{source_id}', which is not listed under [[sources]]")]
    UnknownSource { item: String, source_id: String },
    #[error("exclusive pair {a}/{b} names a criterion that does not exist")]
    UnknownPairCode { a: String, b: String },
    #[error("combination cap {a}/{b}: {problem}")]
    BadCombinationCap { a: String, b: String, problem: String },
    #[error("criterion {0}: a strength-guide situation is empty or appears twice")]
    BadSituation(String),
    #[error("criterion {0}: its strength guide offers no answer that applies")]
    GuideWithoutAnswer(String),
    #[error("criterion {0}: guide_source is set but the criterion has no guide")]
    GuideSourceWithoutGuide(String),
    #[error("source {0} appears twice under [[sources]]")]
    DuplicateSource(String),
    #[error(
        "criterion {0} has a strength guide, but the helper that sets {0} cannot answer a guide; remove the guide from {0}"
    )]
    GuideOnHelperCriterion(String),
    #[error("criterion {0}: original_strength must be a recorded strength different from today's default")]
    BadOriginalStrength(String),
    #[error("exclusive pair {0}: the two criteria must differ and the pair must appear once")]
    BadExclusivePair(String),
    #[error(
        "class thresholds must fall in strict order (pathogenic > likely_pathogenic > vus > likely_benign) and vus must be 0"
    )]
    BadThresholds,
    #[error(
        "point values must satisfy 0 < supporting < moderate < strong < very_strong, and stand_alone must be enough on its own for Benign (more than the likely_benign limit); all at most {MAX_POINTS}"
    )]
    BadPoints,
    #[error("criterion {code} has strength stand_alone but is not a benign criterion")]
    StandAloneNotBenign { code: String },
    #[error("criterion {code}: its default strength is not among the strengths a curator may choose")]
    DefaultNotAllowed { code: String },
    #[error("criterion {code}: its strength guide has no source, or offers a strength the criterion does not allow")]
    BadGuide { code: String },
    #[error(
        "criterion {0}: its gene-level question needs a guide, a known source, and distinct answers of at most 3 steps"
    )]
    BadGeneLevel(String),
    #[error("criterion {code}: max_strength is not a strength a record can use")]
    MaxStrengthNotRecorded { code: String },
    #[error("criterion {code}: levels must be strengths a record can use, weakest first, each once")]
    BadLevels { code: String },
    #[error("the rule file has no criteria, or has criteria for only one direction")]
    MissingCriteria,
    #[error("the rule set is marked reviewed but has no reviewer name or no review date in the form YYYY-MM-DD")]
    ReviewIncomplete,
    #[error("the rule set is marked reviewed but a complete human sign-off list has not been checked")]
    ReviewSignoffsRequired,
    #[error("functional evidence limits: {0}")]
    BadFunctional(String),
    #[error("co-segregation and phenotype limits: {0}")]
    BadLocusEvidence(String),
    #[error("non-segregation situations: {0}")]
    BadNonSegregation(String),
    #[error("de novo points: {0}")]
    BadDeNovo(String),
    #[error("population frequency: {0}")]
    BadPopulation(String),
    #[error("PM3 points: {0}")]
    BadPm3(String),
    #[error("BA1 reference: {0}")]
    BadBa1(String),
    #[error("predictor {id}: {problem}")]
    BadPredictor { id: String, problem: String },
    #[error("VUS tiers: {0}")]
    BadTiers(String),
}
