//! One public annotation, as text for a person and as values for a program.
//!
//! A screen that needs a number takes it from `measure`. It never searches the text for it.

use serde::Serialize;

use crate::SourceError;

/// One public annotation for the checked allele. A curator chooses which to keep.
#[derive(Debug, Clone, PartialEq)]
pub struct Finding {
    pub source: String,
    pub text: String,
    pub pmids: Vec<u64>,
    /// The same fact as `text`, in typed form. None when the source gave only words.
    pub measure: Option<Measure>,
}

impl Finding {
    pub(crate) fn new(source: impl Into<String>, text: impl Into<String>, measure: Option<Measure>) -> Self {
        Self { source: source.into(), text: text.into(), pmids: Vec::new(), measure }
    }
}

/// What a finding measured.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Measure {
    /// A computer prediction, as the tool scored it.
    Score { tool: Tool, value: f64 },
    /// How often the allele was seen in a population dataset.
    Frequency { value: f64 },
    /// The dataset has no record of the allele. This does not prove the site was covered.
    Absent,
    /// The dataset has no called alleles at this site, so it says nothing about the frequency.
    NoCoverage,
    /// Publications that name the variant or its site.
    Citations,
}

/// The prediction tools the sources report.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum Tool {
    Revel,
    #[serde(rename = "alphamissense")]
    AlphaMissense,
    #[serde(rename = "spliceai")]
    SpliceAi,
    Pangolin,
    Cadd,
    #[serde(rename = "popeve")]
    PopEve,
    Eve,
    #[serde(rename = "esm1v")]
    Esm1v,
    Sift,
    #[serde(rename = "polyphen2")]
    PolyPhen2,
}

/// Read a score that a source sends as text, for example `"0.828"`.
pub(crate) fn score_from_text(text: &str, source: &str) -> Result<f64, SourceError> {
    text.trim()
        .parse::<f64>()
        .ok()
        .filter(|value| value.is_finite())
        .ok_or_else(|| SourceError::Unexpected(format!("{source} sent a score that is not a number")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_score_sent_as_text_is_read_as_the_number_it_is_or_refused() {
        assert_eq!(score_from_text("0.828", "gnomAD").unwrap(), 0.828);
        assert_eq!(score_from_text("1.0e-2", "gnomAD").unwrap(), 0.01);
        assert_eq!(score_from_text("-0.0200", "gnomAD").unwrap(), -0.02);
        for damaged in ["", "NaN", "inf", "0.8 (high)", "0,8"] {
            assert!(score_from_text(damaged, "gnomAD").is_err(), "{damaged}");
        }
    }

    #[test]
    fn a_measure_is_sent_with_its_kind_and_the_tool_names_the_rules_use() {
        let sent = |measure| serde_json::to_string(&measure).unwrap();
        assert_eq!(
            sent(Measure::Score { tool: Tool::AlphaMissense, value: 0.9916 }),
            r#"{"kind":"score","tool":"alphamissense","value":0.9916}"#
        );
        assert_eq!(sent(Measure::NoCoverage), r#"{"kind":"no_coverage"}"#);
    }
}
