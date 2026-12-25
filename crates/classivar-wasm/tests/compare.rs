//! Today's class explained against an earlier report and against the 2015 table, on the
//! published RYR1 case (CA024770; sources in `crates/classivar/src/view/real_case.rs`).

use classivar_wasm::{compare, engine};
use serde_json::{Value, json};

const MYOPATHY: &str = "MONDO:0100150";

/// The Congenital Myopathies panel's evidence as today's, with these earlier reports.
fn case(records: Value) -> Value {
    let mut case: Value = serde_json::from_str(&engine::new_case("2026-12-25").unwrap()).unwrap();
    case["variant"] = "NM_000540.3(RYR1):c.7354C>T".into();
    case["gene_decision"] = "established".into();
    case["condition"] = json!({"name": "RYR1-related myopathy", "mondo": MYOPATHY, "inheritance": "unknown"});
    case["today"] = json!([
        {"code": "PP3", "strength": "supporting"}, {"code": "PS3", "strength": "moderate"},
        {"code": "PM2", "strength": "supporting"}, {"code": "PS4", "strength": "strong"},
        {"code": "PP1", "strength": "strong"}
    ]);
    case["records"] = records;
    case
}

fn report(year: u16, class: Value, mondo: &str, criteria: Value) -> Value {
    json!({"label": "Panel", "year": year, "class": class, "criteria": criteria,
           "condition": {"name": "a condition", "mondo": mondo, "inheritance": "unknown"}})
}

fn compared(case: &Value) -> Value {
    serde_json::from_str(&compare::compare_reports(&case.to_string()).unwrap()).unwrap()
}

fn table(case: &Value) -> Value {
    serde_json::from_str(&compare::combining_table(&case.to_string()).unwrap()).unwrap()
}

fn mhs_criteria() -> Value {
    json!([{"code": "PP1", "strength": "moderate"}, {"code": "PM1", "strength": "moderate"},
           {"code": "PS4", "strength": "moderate"}, {"code": "PS3", "strength": "moderate"}])
}

#[test]
fn a_higher_class_names_every_change_from_the_latest_report() {
    let older = report(2019, json!("vus"), MYOPATHY, json!([]));
    let latest = report(2023, json!("likely_pathogenic"), MYOPATHY, mhs_criteria());
    let result = compared(&case(json!([older, latest])));
    assert_eq!(result["compared"], 1);
    assert_eq!(result["verdict"]["title"], "Higher class today");
    let changes: Vec<&str> = result["changes"].as_array().unwrap().iter().map(|c| c.as_str().unwrap()).collect();
    assert_eq!(changes.len(), 5, "{changes:?}");
    for code in ["PM2 · Today Supporting", "PM1 · Entered for", "PS4 · Today Strong", "PP1 · Today Strong", "PP3"] {
        assert!(changes.iter().any(|c| c.contains(code)), "{code} in {changes:?}");
    }
    assert_eq!(result["note"], Value::Null);
}

#[test]
fn the_curators_choice_wins_over_the_latest_date() {
    let older = report(2019, json!("likely_pathogenic"), MYOPATHY, mhs_criteria());
    let mut case = case(json!([older, report(2026, json!("pathogenic"), MYOPATHY, json!([]))]));
    assert_eq!(compared(&case)["compared"], 1);
    case["comparison_record"] = 0.into();
    assert_eq!(compared(&case)["compared"], 0);
}

#[test]
fn a_report_for_another_condition_is_never_compared() {
    let other = report(2023, json!("likely_pathogenic"), "MONDO:0007783", mhs_criteria());
    let result = compared(&case(json!([other])));
    assert_eq!(
        (&result["comparable"], &result["compared"], &result["verdict"]),
        (&json!([]), &Value::Null, &Value::Null)
    );
    assert!(result["note"].as_str().unwrap().contains("different condition"));
}

#[test]
fn equal_dates_wait_for_a_choice_and_no_reports_say_nothing() {
    let same = report(2023, json!("vus"), MYOPATHY, json!([]));
    let result = compared(&case(json!([same, same])));
    assert_eq!(result["comparable"], json!([0, 1]));
    assert!(result["note"].as_str().unwrap().contains("Choose the report"));
    let none = compared(&case(json!([])));
    assert_eq!((&none["note"], &none["verdict"]), (&Value::Null, &Value::Null));
}

#[test]
fn a_report_without_criteria_or_class_says_what_is_missing() {
    let without_criteria = compared(&case(json!([report(2023, json!("vus"), MYOPATHY, json!([]))])));
    assert_eq!(without_criteria["verdict"]["title"], "Higher class today");
    assert_eq!(without_criteria["changes"], json!([]), "nobody knows which criteria the report used");
    assert!(without_criteria["note"].as_str().unwrap().contains("cannot say what changed"));
    let without_class = compared(&case(json!([report(2023, Value::Null, MYOPATHY, mhs_criteria())])));
    assert_eq!(without_class["verdict"], Value::Null);
    assert!(without_class["note"].as_str().unwrap().contains("states no class"));
}

#[test]
fn the_table_marks_met_rows_and_is_absent_without_evidence() {
    let full = table(&case(json!([])));
    assert_eq!(full["summary"], "Met: ≥2 Strong (Pathogenic). The 2015 table gives Pathogenic.");
    let pathogenic = &full["groups"][0];
    assert_eq!((&pathogenic["classKey"], &pathogenic["met"]), (&json!("pathogenic"), &json!(1)));
    let met = pathogenic["rows"].as_array().unwrap().iter().find(|row| row["met"] == true).unwrap();
    assert_eq!(met["needs"], json!([{"held": 2, "asked": 2}]));
    let mut empty = case(json!([]));
    empty["today"] = json!([]);
    assert_eq!(table(&empty), Value::Null);
}
