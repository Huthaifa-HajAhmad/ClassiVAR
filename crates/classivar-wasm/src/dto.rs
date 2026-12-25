//! DTO types serialized across the WebAssembly boundary.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "CriterionGuide"))]
pub struct CriterionGuideDto {
    pub id: String,
    pub label: String,
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub strength: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "CriterionGeneLevel"))]
pub struct CriterionGeneLevelDto {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "ClassMinPoints"))]
pub struct ClassMinPointsDto {
    pub pathogenic: i32,
    pub likely_pathogenic: i32,
    pub vus: i32,
    pub likely_benign: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "Criterion"))]
pub struct CriterionDto {
    pub code: String,
    pub title: String,
    pub description: String,
    #[cfg_attr(feature = "ts", ts(as = "Vec<classivar_core::Strength>"))]
    pub strengths: Vec<String>,
    /// Every strength an earlier report may have recorded, also those above today's limit.
    #[serde(rename = "recordedStrengths")]
    #[cfg_attr(feature = "ts", ts(as = "Vec<classivar_core::Strength>"))]
    pub recorded_strengths: Vec<String>,
    #[serde(rename = "defaultStrength")]
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub default_strength: String,
    #[serde(default)]
    pub discouraged: bool,
    pub guides: Vec<CriterionGuideDto>,
    #[serde(rename = "geneLevels")]
    pub gene_levels: Vec<CriterionGeneLevelDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "AssessmentItem"))]
pub struct AssessmentItemDto {
    pub code: String,
    pub points: i32,
    pub counted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "Assessment"))]
pub struct AssessmentDto {
    pub status: String,
    pub points: i32,
    pub classification: Option<String>,
    pub reasons: Vec<String>,
    pub items: Vec<AssessmentItemDto>,
    pub warnings: Vec<String>,
    #[serde(rename = "classMinPoints")]
    pub class_min_points: ClassMinPointsDto,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "OpenedCase"))]
pub struct OpenedCaseDto {
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::CaseFile"))]
    pub case_file: serde_json::Value,
    pub notes: Vec<String>,
    /// What to say about the rules the case was saved with, when they are not proven to be today's.
    pub rules_note: Option<String>,
    /// The case was saved with other rules, so its class may differ.
    pub rules_differ: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "ErepoRow"))]
pub struct ErepoRowDto {
    pub kind: String,
    pub classification: Option<String>,
    pub classic_classification: Option<String>,
    pub points: i32,
    pub pathogenic_points: i32,
    pub benign_points: i32,
    pub both_sides_met: bool,
    pub conflicts: usize,
    pub combination_overuse: usize,
    pub withheld: bool,
}
