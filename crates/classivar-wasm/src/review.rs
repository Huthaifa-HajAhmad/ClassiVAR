//! Phase 5 pure-Rust review planning, guide strength checking and re-exported helper readers.

use std::collections::{BTreeMap, BTreeSet};

use classivar_core::case::{OpenStep, Progress, ReviewState, StepReason, step_name};
use classivar_core::rules::ReviewStep;
use classivar_core::{CaseFile, RuleSet};

use crate::engine::with_active_rules;
use crate::explain::{rules_status, strength_key};
use crate::review_dto::*;
use crate::rules_bundle::{build_rules_bundle, hint_dto};

pub use crate::helpers::{
    read_de_novo, read_functional_controls, read_locus, read_non_segregation, read_oddspath, read_pm3, read_population,
    read_predictor,
};

fn to_json<T: serde::Serialize>(value: &T) -> Result<String, String> {
    serde_json::to_string(value).map_err(|error| error.to_string())
}

fn state_key(state: ReviewState) -> String {
    match state {
        ReviewState::Applied => "applied",
        ReviewState::DoesNotApply => "does_not_apply",
        ReviewState::Deferred => "deferred",
        ReviewState::NotYetReviewed => "not_yet_reviewed",
        ReviewState::ReferenceOnly => "reference_only",
    }
    .to_string()
}

fn progress_dto(p: Progress) -> ProgressDto {
    ProgressDto { reviewed: p.reviewed, deferred: p.deferred, total: p.total }
}

/// Full metadata, sources, detailed criteria, facts, guided path and helper tables for the active rules.
pub fn rules_bundle() -> Result<String, String> {
    with_active_rules(|rules, is_custom| to_json(&build_rules_bundle(rules, is_custom)))
}

/// For every criterion, the criteria applied today that cannot stand beside it.
fn rivals_today(rules: &RuleSet, case: &CaseFile) -> BTreeMap<String, Vec<String>> {
    let applied = |code: &str| case.today.iter().any(|item| item.code == code);
    let named = |code: &str| rules.rivals(applied, code).into_iter().map(String::from).collect::<Vec<_>>();
    rules.criteria.iter().map(|c| (c.code.clone(), named(&c.code))).filter(|(_, found)| !found.is_empty()).collect()
}

fn suggested_step(rules: &RuleSet, case: &CaseFile, plan: &StepPlanDto, open: &OpenStep) -> SuggestedStepDto {
    let rank_kind = match open.reason {
        StepReason::Hint(_) => "hint",
        StepReason::Deferred(_) => "deferred",
        StepReason::Observations { .. } => "observation",
        StepReason::Unreviewed(_) => "unreviewed",
    };
    let bears_on_step = |codes: &BTreeSet<String>| codes.iter().any(|code| open.step.criteria.contains(code));
    let known = case.review.observations.iter().filter(|kept| bears_on_step(&kept.codes));
    SuggestedStepDto {
        id: plan.id.clone(),
        index: open.index,
        name: plan.name.clone(),
        question: plan.question.clone(),
        rank_kind: rank_kind.to_string(),
        reason: open.reason.text(rules),
        missing_codes: plan.unreviewed_codes.iter().chain(&plan.deferred_codes).cloned().collect(),
        known_findings: known.map(|kept| format!("{} — {}", kept.source, kept.finding)).collect(),
    }
}

fn build_step_plan(rules: &RuleSet, case: &CaseFile, index: usize, step: &ReviewStep) -> StepPlanDto {
    let progress = case.review.progress(rules, &case.today, &step.criteria);
    let mut deferred_codes = Vec::new();
    let mut unreviewed_codes = Vec::new();
    let mut applied_codes = Vec::new();
    for code in &step.criteria {
        match case.review.state(rules, &case.today, code) {
            ReviewState::Deferred => deferred_codes.push(code.clone()),
            ReviewState::NotYetReviewed => unreviewed_codes.push(code.clone()),
            ReviewState::Applied => applied_codes.push(code.clone()),
            ReviewState::DoesNotApply | ReviewState::ReferenceOnly => {}
        }
    }
    let observation_count =
        case.review.observations.iter().filter(|obs| obs.codes.iter().any(|code| step.criteria.contains(code))).count();
    let matching_hints = step.matching_hints(&case.review.facts).into_iter().map(|h| hint_dto(rules, h)).collect();
    StepPlanDto {
        id: step.id.clone(),
        index,
        name: step_name(&step.id),
        question: step.question.clone(),
        criteria: step.criteria.clone(),
        helper: step.helper.clone(),
        progress: progress_dto(progress),
        matching_hints,
        deferred_codes,
        unreviewed_codes,
        applied_codes,
        observation_count,
    }
}

/// Deterministic review plan for Suggested, Guided and All criteria views.
pub fn review_plan(case_json: &str, open_step: Option<usize>) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let case = CaseFile::from_json(case_json, rules).map_err(|error| error.to_string())?;
        let rule_mismatch = case.saved_with_other_rules(rules);
        let rule_mismatch_message = rule_mismatch.then(|| {
            format!(
                "This case was saved with rules {} v{} and the engine uses {} v{}, so classes may differ from what you saw.",
                case.rule_set.id, case.rule_set.version, rules.meta.id, rules.meta.version
            )
        });
        let criteria_states = rules
            .criteria
            .iter()
            .map(|c| (c.code.clone(), state_key(case.review.state(rules, &case.today, &c.code))))
            .collect();
        let path = rules.path.as_deref().unwrap_or(&[]);
        let steps: Vec<StepPlanDto> =
            path.iter().enumerate().map(|(index, step)| build_step_plan(rules, &case, index, step)).collect();
        let suggest = |open: OpenStep| suggested_step(rules, &case, &steps[open.index], &open);
        let suggested_order = case.review.open_steps(rules, &case.today).into_iter().map(suggest).collect();
        let next_step = case.review.next_step(rules, &case.today, open_step).map(suggest);
        let allele_id = case.identity.as_ref().and_then(|id| id.allele_id.as_deref());
        to_json(&ReviewPlanDto {
            status: rules_status(rules),
            rule_set_id: rules.meta.id.clone(),
            rule_set_version: rules.meta.version.clone(),
            rule_mismatch,
            rule_mismatch_message,
            total_progress: progress_dto(case.review.total_progress(rules, &case.today)),
            set_aside: case.review.set_aside(rules).into_iter().map(String::from).collect(),
            criteria_states,
            steps,
            suggested_order,
            next_step,
            rivals: rivals_today(rules, &case),
            ba1_exception: rules.on_ba1_exception_list(allele_id),
        })
    })
}

/// Ask the active rule engine what strength a guide situation + gene-level answer give.
pub fn check_guide_strength(code: &str, situation: &str, gene_level: Option<String>) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let Some(criterion) = rules.criterion(code) else {
            return Err(format!("Unknown criterion '{code}'."));
        };
        if !criterion.gene_level.is_empty() && gene_level.is_none() {
            return to_json(&GuideStrengthDto {
                strength: None,
                reason: Some("Choose the gene-level answer first to compute the applicable strength.".to_string()),
            });
        }
        let strength = criterion.strength_for(situation, gene_level.as_deref());
        let reason = if strength.is_none() {
            Some("This combination does not support applying this criterion.".to_string())
        } else {
            None
        };
        to_json(&GuideStrengthDto { strength: strength.map(strength_key), reason })
    })
}
