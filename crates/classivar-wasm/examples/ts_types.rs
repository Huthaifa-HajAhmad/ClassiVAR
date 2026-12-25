//! Prints `web/src/generated/engine.ts`: the TypeScript types of everything the engine
//! sends or reads, and the size limits both sides share. Run after changing a DTO or a
//! saved-case type:
//!   cargo run -p classivar-wasm --features ts --example ts_types > web/src/generated/engine.ts

use classivar_core::case::*;
use classivar_core::variant::{Build, VariantIdentity};
use classivar_core::*;
use classivar_wasm::notation_dto::{RecognizedNotationDto, RecognizedStatus};
use classivar_wasm::{compare_dto::*, dto::*, review_dto::*};
use ts_rs::{Config, TS};

macro_rules! types {
    ($cfg:expr, $($ty:ty),* $(,)?) => { $( print_type::<$ty>($cfg); )* };
}

macro_rules! limits {
    ($($name:ident),* $(,)?) => { $( println!("export const {} = {};", stringify!($name), $name); )* };
}

fn print_type<T: TS>(cfg: &Config) {
    if let Some(docs) = T::docs() {
        print!("{docs}");
    }
    println!("export {}\n", T::decl(cfg));
}

fn main() {
    let cfg = &Config::new().with_large_int("number");
    println!("// Generated from the Rust types by crates/classivar-wasm/examples/ts_types.rs. Do not edit.\n");
    types!(cfg, Class, Strength, Build, Inheritance, GeneDecision, ReviewDecision, Origin);
    types!(cfg, RuleSetRef, Applied, Condition, VariantIdentity, RecordSource, SavedRecord);
    types!(cfg, Observation, CaseReview, CaseFile);
    types!(cfg, CriterionGuideDto, CriterionGeneLevelDto, ClassMinPointsDto, CriterionDto);
    types!(cfg, AssessmentItemDto, AssessmentDto, OpenedCaseDto, RecognizedStatus, RecognizedNotationDto);
    types!(cfg, RuleMetaDto, SourceDto, GuideDetailDto, GeneLevelDetailDto, CriterionDetailDto);
    types!(cfg, FactDto, HintDto, ReviewStepDto, ExclusivePairDto, RulesBundleDto);
    types!(cfg, ProgressDto, StepPlanDto, SuggestedStepDto, ReviewPlanDto, GuideStrengthDto);
    types!(cfg, CutoffDto, PopulationTableDto, PredictorTableDto, FunctionalTableDto, YieldStepDto);
    types!(cfg, SegregationKindDto, LocusTableDto, NonSegregationSituationDto, NonSegregationTableDto);
    types!(cfg, DeNovoPhenotypeDto, DeNovoTableDto, Pm3RowDto, Pm3TableDto, HelperTablesDto);
    types!(cfg, EvidenceReadingDto, PopulationFindingDto, PopulationResultDto, LocusChoiceDto, LocusReadingDto);
    types!(cfg, rules::GroupFrequency, rules::ContinentalReading);
    types!(cfg, NonSegregationReadingDto, DeNovoReadingDto, Pm3ReadingDto);
    types!(cfg, VerdictDto, ReportComparisonDto, TableNeedDto, TableLineDto, TableGroupDto, CombiningTableDto);
    limits!(MAX_VARIANT_CHARS, MAX_CONDITION_CHARS, MAX_LAB_CHARS, MAX_GENE_SYMBOL_CHARS, MAX_REASON_CHARS);
    limits!(MAX_OBSERVATION_CHARS, MAX_OBSERVATIONS, MAX_REVIEW_NAME_CHARS, MAX_REVIEW_ENTRIES, MAX_RECORDS);
    limits!(MAX_SOURCE_CHARS, MAX_NARRATIVE_CHARS, MAX_PUBMED_IDS, MAX_PUBMED_ID_CHARS, MIN_YEAR, MAX_YEAR);
}
