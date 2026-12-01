//! A saved case: everything the curator entered, in a file they can keep, open
//! again, and attach to a review.
//!
//! The file is JSON. It holds the variant name, the gene, the gene decision, the
//! evidence for today and for each earlier record, and which rules and which
//! program version were used. Layout 1 files can still open; saved layout is
//! `CASE_FORMAT`. Optional fields added later remain optional so older files
//! still open: the checked variant identity, the case's condition, and
//! each record's condition and source. It holds no results: the class is worked out again
//! when the case is opened, so an old file can never show a stale class.
//!
//! Do not put patient names or identifiers in the variant name, conditions, or
//! free-text reasons. Local storage is not a promise that a file is non-sensitive;
//! the file is a plain text file on the curator's computer.

use serde::{Deserialize, Serialize};

mod progress;
mod review;
pub use progress::{Progress, ReviewState};
pub use review::{CaseReview, MAX_REVIEW_ANSWER_CHARS, MAX_REVIEW_ENTRIES, MAX_REVIEW_NAME_CHARS, ReviewDecision};

use crate::assess::{Applied, AssessError, Counting};
use crate::condition::{Condition, MAX_CONDITION_CHARS};
use crate::model::Class;
use crate::rules::{RuleSet, RuleSetRef};
use crate::variant::{MAX_CODING_NAMES, VariantIdentity};

/// The version of the file layout. Raise it when a change would make an old
/// reader misunderstand a new file.
pub const CASE_FORMAT: u32 = 2;

/// The most earlier records one case can hold. The history table gets unreadable
/// long before this; the cap also keeps a damaged file from filling the screen.
pub const MAX_RECORDS: usize = 30;
/// Largest case file accepted by `CaseFile::from_json`, before JSON parsing.
pub const MAX_CASE_INPUT_BYTES: usize = 4 * 1024 * 1024;
/// Longest rule id/version or criterion/guide id in a saved case.
pub const MAX_RULE_REF_CHARS: usize = 120;
/// Longest criterion code in saved evidence.
pub const MAX_APPLIED_CODE_CHARS: usize = 80;
/// Longest stable guide/gene-level id in saved evidence.
pub const MAX_GUIDE_ID_CHARS: usize = 80;

// The longest each field can be, in characters. The app types against the same caps
// (the public ones), so a file with longer fields cannot come from this app; it is
// refused with the field's name instead of being rendered.
/// The longest variant name, in characters.
pub const MAX_VARIANT_CHARS: usize = 300;
const MAX_GENE_CHARS: usize = 40;
const MAX_STAMP_CHARS: usize = 40;
/// The longest lab or source name of an earlier record, in characters.
pub const MAX_LAB_CHARS: usize = 60;
const MAX_TIER_CHARS: usize = 40;
/// The longest accession, review status, date or criteria text of an imported record.
pub const MAX_SOURCE_CHARS: usize = 300;
// The range the year buttons use; a file from elsewhere gets the same range.
/// The earliest and latest year of an earlier record.
pub const MIN_YEAR: u16 = 2000;
pub const MAX_YEAR: u16 = 2100;

/// The first thing a file must say: its layout version.
#[derive(Deserialize)]
struct CaseHeader {
    format: u32,
}

/// The curator's own answer to: does this gene cause this disease?
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GeneDecision {
    NotDecided,
    Established,
    NotEstablished,
}

/// Where an earlier record came from, when it was imported from ClinVar.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RecordSource {
    /// The ClinVar submission, for example `SCV000145419`.
    pub accession: String,
    /// ClinVar's review status of the submission, as ClinVar writes it.
    pub review_status: String,
    /// The date the lab last evaluated the variant, `YYYY-MM-DD`, if given.
    pub last_evaluated: Option<String>,
    /// Criteria codes the lab named in its comment, as written (for example
    /// "PP5, PS4_moderate, PVS1"). Shown as text; they are applied only by the curator.
    pub stated_criteria: Option<String>,
    /// UTC date of the import, `YYYY-MM-DD`.
    pub imported_on: String,
}

/// What an earlier record (for example a lab in ClinVar) said and used.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SavedRecord {
    pub label: String,
    pub year: crate::ReportDate,
    /// None until the curator says what the record reported.
    pub class: Option<Class>,
    /// The VUS sub-tier the record named (for example "VUS-low"), if any. Older
    /// files do not have this field, so it may be missing.
    #[serde(default)]
    pub reported_tier: Option<String>,
    /// The condition the record classified the variant for, if known.
    #[serde(default)]
    pub condition: Option<Condition>,
    /// Where the record came from, if it was imported.
    #[serde(default)]
    pub source: Option<RecordSource>,
    pub criteria: Vec<Applied>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CaseFile {
    pub format: u32,
    /// The version of ClassiVAR that wrote the file.
    pub app_version: String,
    /// UTC date of saving, `YYYY-MM-DD`.
    pub saved_on: String,
    /// The rules in use when the file was saved.
    pub rule_set: RuleSetRef,
    pub variant: String,
    pub gene: String,
    pub gene_decision: GeneDecision,
    pub today: Vec<Applied>,
    pub records: Vec<SavedRecord>,
    /// Report chosen when several evaluation dates could be the latest.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comparison_record: Option<usize>,
    /// The variant as the ClinGen Allele Registry identified it, if it was checked.
    #[serde(default)]
    pub identity: Option<VariantIdentity>,
    /// The condition the case classifies the variant for, if named.
    #[serde(default)]
    pub condition: Option<Condition>,
    /// Explicit review answers; absent in cases saved before guided review.
    #[serde(default, skip_serializing_if = "CaseReview::is_empty")]
    pub review: CaseReview,
}

#[derive(Debug, thiserror::Error)]
pub enum CaseError {
    #[error("invalid review answers: {0}")]
    BadReview(String),
    #[error("this is not a ClassiVAR case file: {0}")]
    Parse(#[from] serde_json::Error),
    #[error(
        "this file uses layout version {0}, which this program does not know (it knows version {CASE_FORMAT}); it was probably saved by a newer ClassiVAR"
    )]
    UnknownFormat(u32),
    #[error("{place} is longer than {max} characters, so this cannot be a ClassiVAR case file")]
    TooLong { place: String, max: usize },
    #[error("the variant identity lists {0} RefSeq coding names and this program opens at most {MAX_CODING_NAMES}")]
    TooManyCodingNames(usize),
    #[error("this file holds {0} earlier records and this program opens at most {MAX_RECORDS}")]
    TooManyRecords(usize),
    #[error("this case file is larger than {MAX_CASE_INPUT_BYTES} bytes and cannot be read safely")]
    TooLarge,
    #[error("{place} cannot be scored with the current rules: {error}")]
    BadEvidence { place: String, error: AssessError },
}

impl CaseFile {
    pub fn to_json(&self) -> String {
        serde_json::to_string_pretty(self).expect("a case is plain data and always converts to JSON")
    }

    /// Read a case and check it once, here, so the rest of the program can trust
    /// it (see `check`).
    pub fn from_json(text: &str, rules: &RuleSet) -> Result<CaseFile, CaseError> {
        // Bound input before allocating/parsing; reject unknown fields at every level.
        if text.len() > MAX_CASE_INPUT_BYTES {
            return Err(CaseError::TooLarge);
        }
        let value: serde_json::Value = serde_json::from_str(text)?;
        // The layout version is read first: a future file whose field names
        // have changed must be refused as "newer program", not as broken JSON.
        let header: CaseHeader = serde_json::from_value(value.clone())?;
        if !matches!(header.format, 1 | CASE_FORMAT) {
            return Err(CaseError::UnknownFormat(header.format));
        }
        if value.get("records").and_then(serde_json::Value::as_array).is_some_and(|r| r.len() > MAX_RECORDS) {
            return Err(CaseError::TooManyRecords(value["records"].as_array().map_or(0, Vec::len)));
        }
        let mut case: CaseFile = serde_json::from_value(value)?;
        case.check(rules)?;
        if header.format == 1 {
            case.format = CASE_FORMAT;
            for record in &mut case.records {
                if let Some(source) = &record.source {
                    let evaluated = crate::ReportDate::from_evaluation(source.last_evaluated.as_deref());
                    let original_year = evaluated
                        .known_year()
                        .or_else(|| crate::ReportDate::from_evaluation(Some(&source.imported_on)).known_year());
                    if record.year.known_year() == original_year {
                        record.year = evaluated;
                    }
                }
            }
        }
        Ok(case)
    }

    /// Is this a case `from_json` would open again? Every field is a size the app
    /// writes, the record count fits the screen, and every criterion exists in
    /// `rules`, is used once, and has a strength the rules accept. Saving asks the
    /// same question first, so the app never writes a file it would refuse to open.
    pub fn check(&self, rules: &RuleSet) -> Result<(), CaseError> {
        if !matches!(self.format, 1 | CASE_FORMAT) {
            return Err(CaseError::UnknownFormat(self.format));
        }
        self.review.check(&self.today)?;
        if self.comparison_record.is_some_and(|i| i >= self.records.len()) {
            return Err(CaseError::BadReview("the selected comparison report is missing".into()));
        }
        let capped = |place: String, value: &str, max: usize| -> Result<(), CaseError> {
            (value.chars().count() <= max).then_some(()).ok_or(CaseError::TooLong { place, max })
        };
        capped("The variant name".to_string(), &self.variant, MAX_VARIANT_CHARS)?;
        capped("The gene name".to_string(), &self.gene, MAX_GENE_CHARS)?;
        if !(self.gene.is_empty() || crate::is_gene_symbol(&self.gene)) {
            return Err(CaseError::BadReview("the saved gene name is not a valid gene symbol".into()));
        }
        capped("The saved-on date".to_string(), &self.saved_on, MAX_STAMP_CHARS)?;
        if !crate::date::is_calendar_date(&self.saved_on) {
            return Err(CaseError::BadReview("saved_on must be a real YYYY-MM-DD date".into()));
        }
        capped("The writing program version".to_string(), &self.app_version, MAX_STAMP_CHARS)?;
        capped("The rule-set id".to_string(), &self.rule_set.id, MAX_RULE_REF_CHARS)?;
        capped("The rule-set version".to_string(), &self.rule_set.version, MAX_RULE_REF_CHARS)?;
        if self.rule_set.id.trim().is_empty() || self.rule_set.version.trim().is_empty() {
            return Err(CaseError::BadReview("rule-set id and version cannot be empty".into()));
        }
        if let Some(condition) = &self.condition {
            capped("The case's condition".to_string(), &condition.name, MAX_CONDITION_CHARS)?;
            capped("The case's condition id".to_string(), condition.mondo.as_deref().unwrap_or(""), MAX_STAMP_CHARS)?;
            check_mondo(condition.mondo.as_deref(), "The case's condition id")?;
        }
        if let Some(field) = self.identity.as_ref().and_then(VariantIdentity::too_long) {
            return Err(CaseError::TooLong {
                place: format!("The variant identity's {field}"),
                max: crate::variant::MAX_IDENTITY_CHARS,
            });
        }
        if let Some(identity) = self.identity.as_ref().filter(|i| i.too_many_coding()) {
            return Err(CaseError::TooManyCodingNames(identity.coding.len()));
        }
        for record in &self.records {
            check_record(record, &capped)?;
        }
        if self.records.len() > MAX_RECORDS {
            return Err(CaseError::TooManyRecords(self.records.len()));
        }
        for applied in self.today.iter().chain(self.records.iter().flat_map(|r| r.criteria.iter())) {
            check_applied(applied, &capped)?;
        }
        // Validate today's block the way old records are read, so a strength that
        // was legal when the case was saved still opens. The screen lowers it to
        // today's cap afterwards and says so.
        rules
            .assess_as(&self.today, Counting::AsRecorded)
            .map_err(|error| CaseError::BadEvidence { place: "Today's evidence".to_string(), error })?;
        for record in &self.records {
            // Earlier records are checked the way they are scored: as they were made.
            rules
                .assess_as(&record.criteria, Counting::AsRecorded)
                .map_err(|error| CaseError::BadEvidence { place: format!("The record '{}'", record.label), error })?;
        }
        Ok(())
    }

    /// Does this case come from other rules than `rules`? The class may then differ from the one the curator saw.
    pub fn saved_with_other_rules(&self, rules: &RuleSet) -> bool {
        self.rule_set != rules.reference()
    }
}

/// Criterion codes and guide ids cannot be unbounded; `reason` keeps its engine limit.
fn check_applied(
    applied: &crate::assess::Applied,
    capped: &impl Fn(String, &str, usize) -> Result<(), CaseError>,
) -> Result<(), CaseError> {
    capped("criterion code".to_string(), &applied.code, MAX_APPLIED_CODE_CHARS)?;
    if applied.code.trim().is_empty() {
        return Err(CaseError::BadReview("criterion code cannot be empty".into()));
    }
    if let Some(situation) = &applied.situation {
        capped("guide answer".to_string(), situation, MAX_GUIDE_ID_CHARS)?;
    }
    if let Some(gene_level) = &applied.gene_level {
        capped("gene-level answer".to_string(), gene_level, MAX_GUIDE_ID_CHARS)?;
    }
    Ok(())
}

fn check_mondo(mondo: Option<&str>, place: &str) -> Result<(), CaseError> {
    if mondo.is_some_and(|id| !crate::condition::is_mondo_id(id)) {
        return Err(CaseError::BadReview(format!("{place} is not a valid MONDO id")));
    }
    Ok(())
}

/// The text fields of one record are the sizes the app writes.
fn check_record(
    record: &SavedRecord,
    capped: &impl Fn(String, &str, usize) -> Result<(), CaseError>,
) -> Result<(), CaseError> {
    let place = |what: &str| format!("The record '{}' {what}", record.label);
    capped(place("lab name"), &record.label, MAX_LAB_CHARS)?;
    if let Some(tier) = &record.reported_tier {
        capped(place("VUS tier name"), tier, MAX_TIER_CHARS)?;
    }
    if let Some(condition) = &record.condition {
        capped(place("condition"), &condition.name, MAX_CONDITION_CHARS)?;
        capped(place("condition id"), condition.mondo.as_deref().unwrap_or(""), MAX_STAMP_CHARS)?;
        check_mondo(condition.mondo.as_deref(), &place("condition id"))?;
    }
    if let Some(source) = &record.source {
        let texts = [
            Some(source.accession.as_str()),
            Some(source.review_status.as_str()),
            source.last_evaluated.as_deref(),
            source.stated_criteria.as_deref(),
            Some(source.imported_on.as_str()),
        ];
        for text in texts.into_iter().flatten() {
            capped(place("ClinVar source"), text, MAX_SOURCE_CHARS)?;
        }
        if source.accession.trim().is_empty() {
            return Err(CaseError::BadReview(place("ClinVar accession cannot be empty")));
        }
        if !crate::date::is_calendar_date(&source.imported_on) {
            return Err(CaseError::BadReview(place("ClinVar import date must be YYYY-MM-DD")));
        }
        if source.last_evaluated.as_deref().is_some_and(|date| !crate::date::is_calendar_date(date)) {
            return Err(CaseError::BadReview(place("ClinVar evaluation date must be YYYY-MM-DD or absent")));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests;
