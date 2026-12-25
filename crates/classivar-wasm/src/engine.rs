//! Pure Rust engine operations exposed to both native tests and WASM bindings.

use std::cell::RefCell;

use classivar_core::benchmark::parse_met;
use classivar_core::case::CaseReview;
use classivar_core::{
    CASE_FORMAT, CaseFile, Counting, Criterion, GeneDecision, RuleSet, TodayLimits, is_calendar_date,
};

use crate::dto::{
    AssessmentDto, AssessmentItemDto, ClassMinPointsDto, CriterionDto, CriterionGeneLevelDto, CriterionGuideDto,
    ErepoRowDto,
};
use crate::explain::{assessment_reasons, assessment_warnings, rules_status, strength_key};
use crate::rules_bundle::build_rules_bundle;

const MAX_RULE_FILE_BYTES: usize = 2 * 1024 * 1024;

thread_local! {
    static CUSTOM_RULES: RefCell<Option<RuleSet>> = const { RefCell::new(None) };
}

pub(crate) fn with_active_rules<T>(f: impl FnOnce(&RuleSet, bool) -> Result<T, String>) -> Result<T, String> {
    CUSTOM_RULES.with(|slot| {
        if let Some(custom) = slot.borrow().as_ref() {
            f(custom, true)
        } else {
            let builtin = RuleSet::builtin().map_err(|error| error.to_string())?;
            f(builtin, false)
        }
    })
}

fn parse_custom_ruleset(rules_toml: &str, signoffs_toml: Option<&str>) -> Result<RuleSet, String> {
    if rules_toml.len() > MAX_RULE_FILE_BYTES {
        return Err("Custom rule file exceeds the 2 MB size limit.".to_string());
    }
    if let Some(signoffs) = signoffs_toml.filter(|s| !s.trim().is_empty()) {
        if signoffs.len() > MAX_RULE_FILE_BYTES {
            return Err("Sign-off file exceeds the 2 MB size limit.".to_string());
        }
        RuleSet::parse_external(rules_toml, || Ok(signoffs.to_string()))
    } else {
        RuleSet::parse(rules_toml).map_err(|error| error.to_string())
    }
}

/// Validate a custom rule TOML (and optional sign-off TOML) without activating it.
pub fn validate_custom_rules(rules_toml: &str, signoffs_toml: Option<&str>) -> Result<String, String> {
    let parsed = parse_custom_ruleset(rules_toml, signoffs_toml)?;
    to_json(&build_rules_bundle(&parsed, true))
}

/// Validate and activate a custom rule TOML in memory (never bypasses human sign-offs).
pub fn set_custom_rules(rules_toml: &str, signoffs_toml: Option<&str>) -> Result<String, String> {
    let parsed = parse_custom_ruleset(rules_toml, signoffs_toml)?;
    let bundle = to_json(&build_rules_bundle(&parsed, true))?;
    CUSTOM_RULES.with(|slot| {
        *slot.borrow_mut() = Some(parsed);
    });
    Ok(bundle)
}

fn validate_case_against_rules(rules: &RuleSet, case_json: &str) -> Result<(), String> {
    let mut case = CaseFile::from_json(case_json, rules).map_err(|error| error.to_string())?;
    case.rule_set = rules.reference();
    case.check(rules).map_err(|error| error.to_string())?;
    let allele_id = case.identity.as_ref().and_then(|id| id.allele_id.as_deref());
    let limits =
        TodayLimits { gene: case.gene_decision, on_ba1_exception_list: rules.on_ba1_exception_list(allele_id) };
    rules.assess_today(&case.today, limits).map_err(|error| error.to_string())?;
    Ok(())
}

/// Validate and activate custom rules only if the current case remains valid and scorable.
pub fn set_custom_rules_for_case(
    rules_toml: &str,
    signoffs_toml: Option<&str>,
    case_json: &str,
) -> Result<String, String> {
    let parsed = parse_custom_ruleset(rules_toml, signoffs_toml)?;
    validate_case_against_rules(&parsed, case_json)?;
    let bundle = to_json(&build_rules_bundle(&parsed, true))?;
    CUSTOM_RULES.with(|slot| {
        *slot.borrow_mut() = Some(parsed);
    });
    Ok(bundle)
}

/// Reset to built-in rules only if the current case remains valid and scorable under built-in rules.
pub fn reset_custom_rules_for_case(case_json: &str) -> Result<String, String> {
    let builtin = RuleSet::builtin().map_err(|error| error.to_string())?;
    validate_case_against_rules(builtin, case_json)?;
    CUSTOM_RULES.with(|slot| {
        *slot.borrow_mut() = None;
    });
    to_json(&build_rules_bundle(builtin, false))
}

/// Clear any active custom rule set and return the built-in rules bundle.
pub fn reset_custom_rules() -> Result<String, String> {
    CUSTOM_RULES.with(|slot| {
        *slot.borrow_mut() = None;
    });
    with_active_rules(|rules, is_custom| to_json(&build_rules_bundle(rules, is_custom)))
}

fn to_json<T: serde::Serialize>(value: &T) -> Result<String, String> {
    serde_json::to_string(value).map_err(|error| error.to_string())
}

/// Build an empty, valid `CaseFile` using the active rules and caller's UTC date (`YYYY-MM-DD`).
pub fn new_case(saved_on: &str) -> Result<String, String> {
    if !is_calendar_date(saved_on) {
        return Err("saved_on must be a real YYYY-MM-DD date".to_string());
    }
    with_active_rules(|rules, _| {
        let case = CaseFile {
            format: CASE_FORMAT,
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            saved_on: saved_on.to_string(),
            rule_set: rules.reference(),
            variant: String::new(),
            gene: String::new(),
            gene_decision: GeneDecision::NotDecided,
            today: Vec::new(),
            records: Vec::new(),
            comparison_record: None,
            identity: None,
            condition: None,
            review: CaseReview::default(),
        };
        case.check(rules).map_err(|error| error.to_string())?;
        Ok(case.to_json())
    })
}

/// Parse and validate a `CaseFile` JSON string, preserving all fields (and upgrading v1 to v2).
pub fn load_case(text: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(text, rules).map_err(|error| error.to_string())?;
        Ok(case.to_json())
    })
}

/// Open a saved case and carry forward `today` evidence onto the active rules, reporting any changes.
pub fn open_case(text: &str) -> Result<String, String> {
    with_active_rules(|rules, _| to_json(&crate::carry::open_case_with_carry_forward(rules, text)?))
}

/// Validate a `CaseFile` JSON payload and format it as canonical pretty JSON.
pub fn save_case(case_json: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(case_json, rules).map_err(|error| error.to_string())?;
        Ok(case.to_json())
    })
}

fn criterion_dto(c: &Criterion) -> CriterionDto {
    let strengths = c.allowed_strengths().into_iter().map(strength_key).collect();
    let guides = c
        .guide
        .iter()
        .filter_map(|g| {
            g.strength.map(|strength| CriterionGuideDto {
                id: g.id.clone(),
                label: g.short.clone(),
                strength: strength_key(strength),
            })
        })
        .collect();
    let gene_levels = c
        .gene_level
        .iter()
        .filter(|g| g.steps.is_some())
        .map(|g| CriterionGeneLevelDto { id: g.id.clone(), label: g.short.clone() })
        .collect();
    CriterionDto {
        code: c.code.clone(),
        title: c.title.clone(),
        description: c.summary.clone(),
        strengths,
        recorded_strengths: c.recorded_strengths().into_iter().map(strength_key).collect(),
        default_strength: strength_key(c.strength),
        discouraged: c.discouraged,
        guides,
        gene_levels,
    }
}

/// Return all criteria from the active rules.
pub fn criteria() -> Result<String, String> {
    with_active_rules(|rules, _| {
        let list: Vec<CriterionDto> = rules.criteria.iter().map(criterion_dto).collect();
        to_json(&list)
    })
}

/// What today's class must respect beyond the evidence: the curator's gene-link answer, and
/// whether the checked variant is on ClinGen's BA1 exception list.
pub(crate) fn today_limits(rules: &RuleSet, case: &CaseFile) -> TodayLimits {
    let allele_id = case.identity.as_ref().and_then(|id| id.allele_id.as_deref());
    TodayLimits { gene: case.gene_decision, on_ba1_exception_list: rules.on_ba1_exception_list(allele_id) }
}

/// Score today's evidence in a validated `CaseFile`, applying today's limits and rule checks.
pub fn assess_case(case_json: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(case_json, rules).map_err(|error| error.to_string())?;
        let assessment =
            rules.assess_today(&case.today, today_limits(rules, &case)).map_err(|error| error.to_string())?;
        let items = assessment
            .items
            .iter()
            .map(|i| AssessmentItemDto { code: i.code.clone(), points: i.points, counted: i.counted })
            .collect();
        let dto = AssessmentDto {
            status: rules_status(rules),
            points: assessment.total_points,
            classification: assessment.class().map(|c| c.label().to_string()),
            reasons: assessment_reasons(&assessment),
            items,
            warnings: assessment_warnings(rules, &case, &assessment),
            class_min_points: ClassMinPointsDto {
                pathogenic: rules.class_min_points.pathogenic,
                likely_pathogenic: rules.class_min_points.likely_pathogenic,
                vus: rules.class_min_points.vus,
                likely_benign: rules.class_min_points.likely_benign,
            },
        };
        to_json(&dto)
    })
}

fn empty_erepo_row(kind: &str) -> ErepoRowDto {
    ErepoRowDto {
        kind: kind.to_string(),
        classification: None,
        classic_classification: None,
        points: 0,
        pathogenic_points: 0,
        benign_points: 0,
        both_sides_met: false,
        conflicts: 0,
        combination_overuse: 0,
        withheld: false,
    }
}

/// Score one ERepo `met` string (`Counting::AsRecorded`) for native-vs-WASM parity verification.
pub fn assess_erepo_row(met: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let Ok(applied) = parse_met(rules, met) else {
            return to_json(&empty_erepo_row("unreadable"));
        };
        if applied.is_empty() {
            return to_json(&empty_erepo_row("no_evidence"));
        }
        let Ok(assessment) = rules.assess_as(&applied, Counting::AsRecorded) else {
            return to_json(&empty_erepo_row("unreadable"));
        };
        let dto = ErepoRowDto {
            kind: "scored".to_string(),
            classification: assessment.class().map(|c| c.label().to_string()),
            classic_classification: assessment.classic_class.map(|c| c.label().to_string()),
            points: assessment.total_points,
            pathogenic_points: assessment.pathogenic_points,
            benign_points: assessment.benign_points,
            both_sides_met: assessment.both_sides_met,
            conflicts: assessment.conflicts.len(),
            combination_overuse: assessment.combination_overuse.len(),
            withheld: assessment.class().is_none(),
        };
        to_json(&dto)
    })
}
