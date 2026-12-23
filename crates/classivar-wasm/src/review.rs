//! Phase 5 pure-Rust review planning, guide strength checking and re-exported helper readers.

use std::collections::BTreeMap;

use classivar_core::case::{Progress, ReviewState};
use classivar_core::rules::ReviewStep;
use classivar_core::{CaseFile, RuleSet};

use crate::engine::with_active_rules;
use crate::explain::{rules_status, strength_key};
use crate::review_dto::*;
use crate::rules_bundle::{build_rules_bundle, hint_dto, hint_note, step_name};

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

fn join_codes(codes: &[String]) -> String {
    match codes {
        [] => String::new(),
        [only] => only.clone(),
        [a, b] => format!("{a} and {b}"),
        [most @ .., last] => format!("{} and {last}", most.join(", ")),
    }
}

fn progress_dto(p: Progress) -> ProgressDto {
    ProgressDto { reviewed: p.reviewed, deferred: p.deferred, total: p.total }
}

fn progress_words(p: &ProgressDto) -> String {
    match (p.total, p.deferred) {
        (0, _) => "Reference only".to_string(),
        (_, 0) => format!("{} of {} reviewed", p.reviewed, p.total),
        _ => format!("{} of {} reviewed, {} deferred", p.reviewed, p.total, p.deferred),
    }
}

/// Full metadata, sources, detailed criteria, facts, guided path and helper tables for the active rules.
pub fn rules_bundle() -> Result<String, String> {
    with_active_rules(|rules, is_custom| to_json(&build_rules_bundle(rules, is_custom)))
}

fn compute_rivals(rules: &RuleSet, case: &CaseFile) -> BTreeMap<String, Vec<String>> {
    let applied: Vec<&str> = case.today.iter().map(|item| item.code.as_str()).collect();
    let mut map = BTreeMap::new();
    for c in &rules.criteria {
        let mut found = Vec::new();
        for pair in &rules.exclusive_pairs {
            let other = if pair.a == c.code {
                pair.b.as_str()
            } else if pair.b == c.code {
                pair.a.as_str()
            } else {
                continue;
            };
            if applied.contains(&other) && !found.iter().any(|x: &String| x == other) {
                found.push(other.to_string());
            }
        }
        if !found.is_empty() {
            map.insert(c.code.clone(), found);
        }
    }
    map
}

fn rank_step(
    rules: &RuleSet,
    case: &CaseFile,
    step: &ReviewStep,
    index: usize,
    plan: &StepPlanDto,
) -> Option<(u8, SuggestedStepDto)> {
    let is_open = plan.progress.reviewed < plan.progress.total || plan.progress.deferred > 0;
    if !is_open {
        return None;
    }
    let known_findings: Vec<String> = case
        .review
        .observations
        .iter()
        .filter(|obs| obs.codes.iter().any(|code| step.criteria.contains(code)))
        .map(|obs| format!("{} — {}", obs.source, obs.finding))
        .collect();
    let mut missing_codes = plan.unreviewed_codes.clone();
    missing_codes.extend(plan.deferred_codes.iter().cloned());

    let (tier, rank_kind, reason) = if let Some(first_hint) = step.matching_hints(&case.review.facts).first() {
        (0, "hint", hint_note(rules, first_hint))
    } else if !plan.deferred_codes.is_empty() {
        (1, "deferred", format!("Deferred: {}", join_codes(&plan.deferred_codes)))
    } else if !known_findings.is_empty() {
        let n = known_findings.len();
        let word = if n == 1 { "observation" } else { "observations" };
        (2, "observation", format!("{n} {word} kept for {}", join_codes(&plan.unreviewed_codes)))
    } else {
        (3, "unreviewed", progress_words(&plan.progress))
    };

    Some((
        tier,
        SuggestedStepDto {
            id: step.id.clone(),
            index,
            name: plan.name.clone(),
            question: step.question.clone(),
            rank_kind: rank_kind.to_string(),
            reason,
            missing_codes,
            known_findings,
        },
    ))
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
        let mut steps = Vec::with_capacity(path.len());
        let mut ranked = Vec::new();
        for (index, step) in path.iter().enumerate() {
            let step_plan = build_step_plan(rules, &case, index, step);
            if let Some((tier, suggested)) = rank_step(rules, &case, step, index, &step_plan) {
                ranked.push((tier, index, suggested));
            }
            steps.push(step_plan);
        }
        ranked.sort_by_key(|(tier, index, _)| (*tier, *index));
        let suggested_order: Vec<SuggestedStepDto> = ranked.into_iter().map(|(_, _, s)| s).collect();
        let next_step = match open_step {
            Some(open) => suggested_order.iter().find(|s| s.index != open).or_else(|| suggested_order.first()).cloned(),
            None => suggested_order.first().cloned(),
        };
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
            rivals: compute_rivals(rules, &case),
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
