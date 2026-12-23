//! DTO types for the seven published evidence helper tables.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CutoffDto {
    pub strength: String,
    pub at: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PopulationTableDto {
    pub ba1_source: String,
    pub ba1_frequency: f64,
    pub ba1_min_alleles: u64,
    pub bs1_source: String,
    pub pm2_source: String,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PredictorTableDto {
    pub id: String,
    pub name: String,
    pub source: String,
    pub reference: String,
    pub note: Option<String>,
    pub calibrated: Option<String>,
    pub min_score: Option<f64>,
    pub max_score: Option<f64>,
    pub eligibility: Option<String>,
    pub pathogenic: Vec<CutoffDto>,
    pub benign: Vec<CutoffDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FunctionalTableDto {
    pub source: String,
    pub controls_moderate_min: u32,
    pub pathogenic: Vec<CutoffDto>,
    pub benign: Vec<CutoffDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YieldStepDto {
    pub at: f64,
    pub points: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SegregationKindDto {
    pub id: String,
    pub label: String,
    pub points_each: f64,
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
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
#[serde(rename_all = "camelCase")]
pub struct NonSegregationSituationDto {
    pub id: String,
    pub label: String,
    pub applies: bool,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NonSegregationTableDto {
    pub source: String,
    pub strength: String,
    pub situations: Vec<NonSegregationSituationDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeNovoPhenotypeDto {
    pub id: String,
    pub label: String,
    pub confirmed: f64,
    pub unconfirmed: f64,
    pub max_points: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeNovoTableDto {
    pub source: String,
    pub recessive_text: String,
    pub notes: Vec<String>,
    pub thresholds: Vec<CutoffDto>,
    pub phenotypes: Vec<DeNovoPhenotypeDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pm3RowDto {
    pub id: String,
    pub label: String,
    pub points: f64,
    pub max_points: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pm3TableDto {
    pub source: String,
    pub notes: Vec<String>,
    pub rows: Vec<Pm3RowDto>,
    pub thresholds: Vec<CutoffDto>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HelperTablesDto {
    pub population: Option<PopulationTableDto>,
    pub predictors: Vec<PredictorTableDto>,
    pub functional: Option<FunctionalTableDto>,
    pub locus_evidence: Option<LocusTableDto>,
    pub non_segregation: Option<NonSegregationTableDto>,
    pub de_novo: Option<DeNovoTableDto>,
    pub pm3: Option<Pm3TableDto>,
}
