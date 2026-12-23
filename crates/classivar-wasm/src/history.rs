use super::engine::with_active_rules;
use classivar_core::{CaseFile, Counting};
use wasm_bindgen::prelude::*;

/// Re-score earlier reports independently using the strengths recorded at the time.
#[wasm_bindgen]
pub fn report_history_json(text: &str) -> Result<String, JsValue> {
    history(text).map(|rows| rows.to_string()).map_err(|error| JsValue::from_str(&error))
}

fn history(text: &str) -> Result<serde_json::Value, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(text, rules).map_err(|error| error.to_string())?;
        let rows = case.records.iter().map(|record| {
            if record.criteria.is_empty() {
                return serde_json::Value::Null;
            }
            match rules.assess_as(&record.criteria, Counting::AsRecorded) {
                Ok(score) => serde_json::json!({
                    "points": score.total_points,
                    "classification": score.class().map(|class| class.label()),
                    "reasons": crate::explain::assessment_reasons(&score),
                }),
                Err(error) => serde_json::json!({"error": error.to_string()}),
            }
        });
        Ok(serde_json::Value::Array(rows.collect()))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn report_mentions_never_score_and_recorded_strengths_are_preserved() {
        let mut case: serde_json::Value =
            serde_json::from_str(&crate::engine::new_case("2026-12-21").unwrap()).unwrap();
        case["variant"] = "CA024770".into();
        case["records"] = serde_json::json!([
            {"label":"ClinGen Congenital Myopathies VCEP","year":2026,"criteria":[]},
            {"label":"ClinGen Congenital Myopathies VCEP","year":2026,
             "criteria":[{"code":"PM2","strength":"moderate"}]}
        ]);
        let scores = history(&case.to_string()).unwrap();
        assert!(scores[0].is_null());
        assert_eq!(scores[1]["points"], 2);
    }
}
