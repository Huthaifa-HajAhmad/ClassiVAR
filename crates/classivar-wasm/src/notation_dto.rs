//! The recognised variant description, as the browser receives it.

use classivar_core::variant::Build;
use serde::Serialize;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum RecognizedStatus {
    #[default]
    Empty,
    Valid,
    /// Readable, but the curator must say which genome build the position is on.
    NeedsBuild,
    Problem,
}

/// Fields that do not apply are left out of the JSON.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", ts(rename = "RecognizedNotation", optional_fields))]
pub struct RecognizedNotationDto {
    pub status: RecognizedStatus,
    pub kind: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transcript: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gene: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub protein: Option<String>,
    /// The build the description itself names.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub embedded_build: Option<Build>,
    /// The build to look it up on: the named one, else the selected one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub effective_build: Option<Build>,
    pub needs_build: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub build_conflict: Option<String>,
    /// True when one id can name several alleles.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ambiguous_id: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}
