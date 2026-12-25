//! WebAssembly adapter over `classivar-core`.

// A panic would lose the curator's work, so errors are returned. Tests may still unwrap.
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

mod carry;
pub mod compare;
pub mod compare_dto;
pub mod dto;
pub mod engine;
mod explain;
mod helper_dto;
mod helpers;
mod history;
pub mod notation;
pub mod notation_dto;
pub mod review;
pub mod review_dto;
mod rules_bundle;

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn new_case_json(saved_on: &str) -> Result<String, JsValue> {
    engine::new_case(saved_on).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn load_case_json(text: &str) -> Result<String, JsValue> {
    engine::load_case(text).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn open_case_json(text: &str) -> Result<String, JsValue> {
    engine::open_case(text).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn save_case_json(case_json: &str) -> Result<String, JsValue> {
    engine::save_case(case_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn criteria_json() -> Result<String, JsValue> {
    engine::criteria().map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn assess_case_json(case_json: &str) -> Result<String, JsValue> {
    engine::assess_case(case_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn compare_reports_json(case_json: &str) -> Result<String, JsValue> {
    compare::compare_reports(case_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn combining_table_json(case_json: &str) -> Result<String, JsValue> {
    compare::combining_table(case_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn assess_erepo_row_json(met: &str) -> Result<String, JsValue> {
    engine::assess_erepo_row(met).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn rules_bundle_json() -> Result<String, JsValue> {
    review::rules_bundle().map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn review_plan_json(case_json: &str, open_step: Option<usize>) -> Result<String, JsValue> {
    review::review_plan(case_json, open_step).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn check_guide_strength_json(code: &str, situation: &str, gene_level: Option<String>) -> Result<String, JsValue> {
    review::check_guide_strength(code, situation, gene_level).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_population_json(input_json: &str, on_ba1_exception_list: bool) -> Result<String, JsValue> {
    review::read_population(input_json, on_ba1_exception_list).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_predictor_json(predictor_id: &str, score: f64) -> Result<String, JsValue> {
    review::read_predictor(predictor_id, score).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_functional_controls_json(
    damaging: bool,
    experimental_controls: bool,
    pathogenic_controls: u32,
    benign_controls: u32,
) -> Result<String, JsValue> {
    review::read_functional_controls(damaging, experimental_controls, pathogenic_controls, benign_controls)
        .map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_population_groups_json(groups_json: &str) -> Result<String, JsValue> {
    review::read_population_groups(groups_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_oddspath_json(value: f64) -> Result<String, JsValue> {
    review::read_oddspath(value).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_locus_json(input_json: &str) -> Result<String, JsValue> {
    review::read_locus(input_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_non_segregation_json(situation_id: &str) -> Result<String, JsValue> {
    review::read_non_segregation(situation_id).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_de_novo_json(input_json: &str) -> Result<String, JsValue> {
    review::read_de_novo(input_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn read_pm3_json(counts_json: &str) -> Result<String, JsValue> {
    review::read_pm3(counts_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn validate_custom_rules_json(rules_toml: &str, signoffs_toml: Option<String>) -> Result<String, JsValue> {
    engine::validate_custom_rules(rules_toml, signoffs_toml.as_deref()).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn set_custom_rules_json(rules_toml: &str, signoffs_toml: Option<String>) -> Result<String, JsValue> {
    engine::set_custom_rules(rules_toml, signoffs_toml.as_deref()).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn set_custom_rules_for_case_json(
    rules_toml: &str,
    signoffs_toml: Option<String>,
    case_json: &str,
) -> Result<String, JsValue> {
    engine::set_custom_rules_for_case(rules_toml, signoffs_toml.as_deref(), case_json)
        .map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn reset_custom_rules_json() -> Result<String, JsValue> {
    engine::reset_custom_rules().map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn reset_custom_rules_for_case_json(case_json: &str) -> Result<String, JsValue> {
    engine::reset_custom_rules_for_case(case_json).map_err(|e| JsValue::from_str(&e))
}

/// Read a variant description with the same reader as the desktop. `selected_build` is
/// `GRCh37` or `GRCh38`; anything else counts as "not chosen".
#[wasm_bindgen]
pub fn recognize_variant_json(text: &str, selected_build: Option<String>) -> Result<String, JsValue> {
    let selected = selected_build.as_deref().and_then(classivar_core::variant::Build::from_token);
    serde_json::to_string(&notation::recognize(text, selected)).map_err(|e| JsValue::from_str(&e.to_string()))
}

/// Is this a single-base change on a GRCh38 nuclear chromosome, the only form ProtVar covers?
#[wasm_bindgen]
pub fn is_grch38_substitution(hgvs: &str) -> bool {
    classivar_core::variant::Substitution::from_grch38(hgvs).is_some()
}

/// Is this a single-base change or a small insertion, deletion or duplication on a GRCh38
/// nuclear chromosome, the forms gnomAD and Ensembl are asked about?
#[wasm_bindgen]
pub fn is_grch38_small_change(hgvs: &str) -> bool {
    classivar_core::variant::SmallChange::from_grch38(hgvs).is_some()
}
