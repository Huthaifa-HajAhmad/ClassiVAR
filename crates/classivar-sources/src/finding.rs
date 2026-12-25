//! One public annotation, as text for a person and as values for a program.
//!
//! A screen that needs a number takes it from `measure`. It never searches the text for it.

use std::ops::RangeInclusive;

use classivar_core::rules::GroupCount;
use serde::Serialize;

/// One public annotation for the checked allele. A curator chooses which to keep.
#[derive(Debug, Clone, PartialEq)]
pub struct Finding {
    pub source: String,
    pub text: String,
    pub pmids: Vec<u64>,
    /// The same fact as `text`, in typed form. None when the source gave only words.
    pub measure: Option<Measure>,
    /// The counts of each group, from a source that gives them.
    pub population: Option<PopulationCounts>,
}

/// One allele in a population dataset, group by group.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PopulationCounts {
    pub groups: Vec<GroupCount>,
    /// The highest filtering allele frequency (FAF95) of any group. None when the source gives none.
    pub filtering_frequency: Option<f64>,
    /// The group with that frequency, as the source names it.
    pub filtering_group: Option<String>,
    /// Quality warnings of the source, in its own words. Empty when the record passed.
    pub quality_warnings: Vec<String>,
    /// People who carry the allele on their only X or Y chromosome. None where people
    /// normally have two copies: on the other chromosomes and in the two regions X and Y share.
    pub hemizygotes: Option<HemizygoteCounts>,
}

/// Hemizygotes: people with one copy of a chromosome, usually males, who carry the allele on it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct HemizygoteCounts {
    /// None when the source gave no count. That is not the same as 0.
    pub total: Option<u64>,
    /// The groups with at least one such person. Empty when the source left out a group's count.
    pub groups: Vec<GroupHemizygotes>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct GroupHemizygotes {
    /// The source's own id, for example `afr` in gnomAD.
    pub id: String,
    pub count: u64,
}

impl Finding {
    pub(crate) fn new(source: impl Into<String>, text: impl Into<String>, measure: Option<Measure>) -> Self {
        Self { source: source.into(), text: text.into(), pmids: Vec::new(), measure, population: None }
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
}

/// Read a score that a source sends as text, for example `"0.828"`. None when it is
/// not a number or lies outside the scale of the tool.
pub(crate) fn score_from_text(text: &str, scale: RangeInclusive<f64>) -> Option<f64> {
    text.trim().parse().ok().filter(|value| scale.contains(value))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_score_sent_as_text_is_read_as_the_number_it_is_or_refused() {
        assert_eq!(score_from_text("0.828", 0.0..=1.0), Some(0.828));
        assert_eq!(score_from_text("1.0e-2", 0.0..=1.0), Some(0.01));
        assert_eq!(score_from_text("-0.0200", -1.0..=1.0), Some(-0.02));
        for damaged in ["", "NaN", "inf", "0.8 (high)", "0,8", "1.5", "-0.1"] {
            assert_eq!(score_from_text(damaged, 0.0..=1.0), None, "{damaged}");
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
