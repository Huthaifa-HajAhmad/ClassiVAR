//! What the browser sees when today's assessment is explained against an earlier report
//! and against the 2015 combining table.

use classivar_core::Class;
use serde::Serialize;

/// Today compared with one earlier report. `note` says what is missing when there is no `verdict`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "ReportComparison"))]
pub struct ReportComparisonDto {
    /// Reports that may be compared, as places in the case's list: those not for another condition.
    pub comparable: Vec<usize>,
    /// The report in use: the curator's choice, or the only one the dates allow to be the latest.
    pub compared: Option<usize>,
    pub verdict: Option<VerdictDto>,
    /// What differs, one sentence each.
    pub changes: Vec<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "ComparisonVerdict"))]
pub struct VerdictDto {
    pub symbol: String,
    pub title: String,
    pub detail: String,
    /// Set when the report's condition is not confirmed to be the case's.
    pub caution: Option<String>,
}

/// The 2015 combining table with today's evidence marked.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "CombiningTable"))]
pub struct CombiningTableDto {
    pub summary: String,
    pub groups: Vec<TableGroupDto>,
}

/// The rows that give one class.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "TableGroup"))]
pub struct TableGroupDto {
    #[serde(rename = "classKey")]
    pub class_key: Class,
    pub label: String,
    /// How many of the rows are met.
    pub met: usize,
    pub rows: Vec<TableLineDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "TableLine"))]
pub struct TableLineDto {
    pub text: String,
    pub met: bool,
    /// Who added the row after 2015, and what a part-way row still needs.
    pub notes: Vec<String>,
    /// For each need of the row: how many criteria count towards it, and how many it asks for.
    pub needs: Vec<TableNeedDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "TableNeed"))]
pub struct TableNeedDto {
    pub held: usize,
    pub asked: usize,
}
