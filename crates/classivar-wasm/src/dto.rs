//! DTO types serialized across the WebAssembly boundary.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CriterionGuideDto {
    pub id: String,
    pub label: String,
    pub strength: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CriterionGeneLevelDto {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClassMinPointsDto {
    pub pathogenic: i32,
    pub likely_pathogenic: i32,
    pub vus: i32,
    pub likely_benign: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CriterionDto {
    pub code: String,
    pub title: String,
    pub description: String,
    pub strengths: Vec<String>,
    #[serde(rename = "defaultStrength")]
    pub default_strength: String,
    #[serde(default)]
    pub discouraged: bool,
    pub guides: Vec<CriterionGuideDto>,
    #[serde(rename = "geneLevels")]
    pub gene_levels: Vec<CriterionGeneLevelDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssessmentItemDto {
    pub code: String,
    pub points: i32,
    pub counted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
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
#[serde(rename_all = "camelCase")]
pub struct OpenedCaseDto {
    pub case_file: serde_json::Value,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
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
