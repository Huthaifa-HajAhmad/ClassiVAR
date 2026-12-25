//! The rules and scoring behind the ClassiVAR.
//!
//! This crate has no screen code. It loads a rule file, adds up the evidence a
//! curator applied, and explains the result. Keeping it separate makes it easy
//! to test and lets other programs reuse it.

#![forbid(unsafe_code)]
// A panic would lose the curator's work, so errors are returned. Tests may still unwrap.
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

pub mod assess;
pub mod benchmark;
pub mod carry;
pub mod case;
pub mod combining_table;
pub mod condition;
pub mod date;
pub mod model;
pub mod reevaluate;
pub mod rules;
pub mod variant;

pub use assess::{
    Applied, AssessError, Assessment, Conflict, Counting, Item, MAX_REASON_CHARS, NextClass, TodayLimits, Warning,
};
pub use carry::carry_forward;
pub use case::{
    CASE_FORMAT, CaseError, CaseFile, GeneDecision, MAX_LAB_CHARS, MAX_RECORDS, MAX_REVIEW_ANSWER_CHARS,
    MAX_REVIEW_ENTRIES, MAX_REVIEW_NAME_CHARS, MAX_SOURCE_CHARS, MAX_VARIANT_CHARS, MAX_YEAR, MIN_YEAR, Progress,
    RecordSource, ReviewState, SavedRecord,
};
pub use combining_table::{Need, ROWS as TABLE_ROWS, TableRow};
pub use condition::{Condition, ConditionMatch, Inheritance, MAX_CONDITION_CHARS, is_mondo_id};
pub use date::{ReportDate, is_calendar_date};
pub use model::{Category, Class, Direction, Strength};
pub use reevaluate::{
    Consistency, Reason, Reevaluation, Rescored, Row, Submission, Verdict, comparison_index, latest_candidates,
};
pub use rules::{
    AssayValidation, BA1_SOURCE, Ba1Exception, Criterion, Cutoff, DeNovoPhenotype, DeNovoReading, DeNovoRules,
    DiseaseArchitecture, EvidenceReading, FunctionalRules, HELPER_CRITERIA, LocusBand, LocusChoice, LocusReading,
    LocusRules, NonSegregationRules, NonSegregationSituation, Pm3Reading, Pm3Row, Pm3Rules, PopulationFacts,
    PopulationFinding, PopulationRules, Predictor, RuleError, RuleMatch, RuleSet, RuleSetRef, SegregationKind,
    YieldStep, max_credible_frequency,
};

/// The longest gene symbol, in characters.
pub const MAX_GENE_SYMBOL_CHARS: usize = 20;

/// Is this text shaped like a gene symbol? Letters, digits and hyphens, up to
/// `MAX_GENE_SYMBOL_CHARS`, ignoring spaces around it. The same rule is used by source lookups.
pub fn is_gene_symbol(text: &str) -> bool {
    let text = text.trim();
    !text.is_empty()
        && text.len() <= MAX_GENE_SYMBOL_CHARS
        && text.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}
