//! DTO types for the seven published evidence helper tables and their readings.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "Cutoff"))]
pub struct CutoffDto {
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub strength: String,
    pub at: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "PopulationTable"))]
pub struct PopulationTableDto {
    pub ba1_source: String,
    pub ba1_frequency: f64,
    pub ba1_min_alleles: u64,
    pub bs1_source: String,
    pub pm2_source: String,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "PredictorTable"))]
pub struct PredictorTableDto {
    pub id: String,
    pub name: String,
    pub source: String,
    pub reference: String,
    pub note: Option<String>,
    #[cfg_attr(feature = "ts", ts(as = "Option<classivar_core::Strength>"))]
    pub calibrated: Option<String>,
    pub min_score: Option<f64>,
    pub max_score: Option<f64>,
    pub eligibility: Option<String>,
    pub pathogenic: Vec<CutoffDto>,
    pub benign: Vec<CutoffDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "FunctionalTable"))]
pub struct FunctionalTableDto {
    pub source: String,
    pub controls_moderate_min: u32,
    pub pathogenic: Vec<CutoffDto>,
    pub benign: Vec<CutoffDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "YieldStep"))]
pub struct YieldStepDto {
    pub at: f64,
    pub points: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "SegregationKind"))]
pub struct SegregationKindDto {
    pub id: String,
    pub label: String,
    pub points_each: f64,
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "LocusTable"))]
pub struct LocusTableDto {
    pub source: String,
    pub cap_points: f64,
    pub yield_text_minimum: f64,
    pub homogeneity_text: String,
    pub notes: Vec<String>,
    pub pp4_yield: Vec<YieldStepDto>,
    pub segregation: Vec<SegregationKindDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "NonSegregationSituation"))]
pub struct NonSegregationSituationDto {
    pub id: String,
    pub label: String,
    pub applies: bool,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "NonSegregationTable"))]
pub struct NonSegregationTableDto {
    pub source: String,
    #[cfg_attr(feature = "ts", ts(as = "classivar_core::Strength"))]
    pub strength: String,
    pub situations: Vec<NonSegregationSituationDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "DeNovoPhenotype"))]
pub struct DeNovoPhenotypeDto {
    pub id: String,
    pub label: String,
    pub confirmed: f64,
    pub unconfirmed: f64,
    pub max_points: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "DeNovoTable"))]
pub struct DeNovoTableDto {
    pub source: String,
    pub recessive_text: String,
    pub notes: Vec<String>,
    pub thresholds: Vec<CutoffDto>,
    pub phenotypes: Vec<DeNovoPhenotypeDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "Pm3Row"))]
pub struct Pm3RowDto {
    pub id: String,
    pub label: String,
    pub points: f64,
    pub max_points: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "Pm3Table"))]
pub struct Pm3TableDto {
    pub source: String,
    pub notes: Vec<String>,
    pub rows: Vec<Pm3RowDto>,
    pub thresholds: Vec<CutoffDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "HelperTables"))]
pub struct HelperTablesDto {
    pub population: Option<PopulationTableDto>,
    pub predictors: Vec<PredictorTableDto>,
    pub functional: Option<FunctionalTableDto>,
    pub locus_evidence: Option<LocusTableDto>,
    pub non_segregation: Option<NonSegregationTableDto>,
    pub de_novo: Option<DeNovoTableDto>,
    pub pm3: Option<Pm3TableDto>,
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
