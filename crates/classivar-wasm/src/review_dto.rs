//! DTO types for Phase 5 review planning, facts/hints, helper readings and custom rules.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

pub use crate::dto::ClassMinPointsDto;
pub use crate::helper_dto::*;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "RuleMeta"))]
pub struct RuleMetaDto {
    pub id: String,
    pub name: String,
    pub version: String,
    pub status: String,
    pub status_label: String,
    pub note: Option<String>,
    pub is_custom: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "RuleSource"))]
pub struct SourceDto {
    pub id: String,
    pub citation: String,
    pub doi: Option<String>,
    pub url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "GuideDetail"))]
pub struct GuideDetailDto {
    pub id: String,
    pub label: String,
    pub situation: String,
    #[cfg_attr(feature = "ts", ts(as = "Option<classivar_core::Strength>"))]
    pub strength: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "GeneLevelDetail"))]
pub struct GeneLevelDetailDto {
    pub id: String,
    pub label: String,
    pub situation: String,
    pub steps: Option<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "CriterionDetail"))]
pub struct CriterionDetailDto {
    pub code: String,
    pub direction: String,
    pub title: String,
    pub description: String,
    #[cfg_attr(feature = "ts", ts(as = "Vec<classivar_core::Strength>"))]
    pub strengths: Vec<String>,
    pub points: BTreeMap<String, i32>,
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub default_strength: String,
    #[cfg_attr(feature = "ts", ts(as = "Option<classivar_core::Strength>"))]
    pub max_strength: Option<String>,
    #[cfg_attr(feature = "ts", ts(as = "Option<classivar_core::Strength>"))]
    pub original_strength: Option<String>,
    pub source: String,
    pub strength_source: String,
    pub discouraged: bool,
    pub note: Option<String>,
    pub guide_source: Option<String>,
    pub gene_level_source: Option<String>,
    pub guides: Vec<GuideDetailDto>,
    pub gene_levels: Vec<GeneLevelDetailDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "RuleFact"))]
pub struct FactDto {
    pub id: String,
    pub question: String,
    pub answers: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "RuleHint"))]
pub struct HintDto {
    pub fact: String,
    pub answer: String,
    pub text: String,
    pub source: String,
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "ReviewStep"))]
pub struct ReviewStepDto {
    pub id: String,
    pub name: String,
    pub question: String,
    pub criteria: Vec<String>,
    pub helper: Option<String>,
    pub hints: Vec<HintDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "ExclusivePair"))]
pub struct ExclusivePairDto {
    pub a: String,
    pub b: String,
    pub reason: String,
    pub source: String,
    pub current_only: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "RulesBundle"))]
pub struct RulesBundleDto {
    pub meta: RuleMetaDto,
    pub class_min_points: ClassMinPointsDto,
    pub sources: Vec<SourceDto>,
    pub criteria: Vec<CriterionDetailDto>,
    pub facts: Vec<FactDto>,
    pub path: Vec<ReviewStepDto>,
    pub exclusive_pairs: Vec<ExclusivePairDto>,
    pub helpers: HelperTablesDto,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "ReviewProgress"))]
pub struct ProgressDto {
    pub reviewed: usize,
    pub deferred: usize,
    pub total: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "StepPlan"))]
pub struct StepPlanDto {
    pub id: String,
    pub index: usize,
    pub name: String,
    pub question: String,
    pub criteria: Vec<String>,
    pub helper: Option<String>,
    pub progress: ProgressDto,
    pub matching_hints: Vec<HintDto>,
    pub deferred_codes: Vec<String>,
    pub unreviewed_codes: Vec<String>,
    pub applied_codes: Vec<String>,
    pub observation_count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "SuggestedStep"))]
pub struct SuggestedStepDto {
    pub id: String,
    pub index: usize,
    pub name: String,
    pub question: String,
    #[cfg_attr(feature = "ts", ts(type = "'hint' | 'deferred' | 'observation' | 'unreviewed'"))]
    pub rank_kind: String,
    pub reason: String,
    pub missing_codes: Vec<String>,
    pub known_findings: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "ReviewPlan"))]
pub struct ReviewPlanDto {
    pub status: String,
    pub rule_set_id: String,
    pub rule_set_version: String,
    pub rule_mismatch: bool,
    pub rule_mismatch_message: Option<String>,
    pub total_progress: ProgressDto,
    pub set_aside: Vec<String>,
    pub criteria_states: BTreeMap<String, String>,
    pub steps: Vec<StepPlanDto>,
    pub suggested_order: Vec<SuggestedStepDto>,
    pub next_step: Option<SuggestedStepDto>,
    pub rivals: BTreeMap<String, Vec<String>>,
    pub ba1_exception: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "GuideStrengthResult"))]
pub struct GuideStrengthDto {
    #[cfg_attr(feature = "ts", ts(as = "Option<classivar_core::Strength>"))]
    pub strength: Option<String>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "EvidenceReading"))]
pub struct EvidenceReadingDto {
    pub code: String,
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub published: String,
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub strength: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "PopulationFinding"))]
pub struct PopulationFindingDto {
    pub code: String,
    pub reading: Option<EvidenceReadingDto>,
    pub why: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "PopulationResult"))]
pub struct PopulationResultDto {
    pub max_credible_frequency: Option<f64>,
    pub findings: Vec<PopulationFindingDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "LocusChoice"))]
pub struct LocusChoiceDto {
    pub pp1: Option<EvidenceReadingDto>,
    pub pp4: Option<EvidenceReadingDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "LocusReading"))]
pub struct LocusReadingDto {
    pub pp1_points: f64,
    pub pp4_points: f64,
    pub sum: f64,
    pub total: f64,
    pub capped: bool,
    pub below_text_minimum: bool,
    pub choices: Vec<LocusChoiceDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "NonSegregationReading"))]
pub struct NonSegregationReadingDto {
    pub situation_id: String,
    pub applies: bool,
    pub text: String,
    pub reading: Option<EvidenceReadingDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "DeNovoReading"))]
pub struct DeNovoReadingDto {
    pub points: f64,
    pub evidence: Option<EvidenceReadingDto>,
    pub pm6: Option<EvidenceReadingDto>,
    pub lowered_for_recessive: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "Pm3Reading"))]
pub struct Pm3ReadingDto {
    pub points: f64,
    pub evidence: Option<EvidenceReadingDto>,
}
