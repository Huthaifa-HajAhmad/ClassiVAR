//! Builds `RulesBundleDto` (metadata, sources, detailed criteria, facts, path, helper tables).

use classivar_core::rules::{Criterion, Cutoff, EvidenceReading, Hint, ReviewStatus};
use classivar_core::{Direction, RuleSet};

use crate::explain::{rules_status, strength_key};
use crate::review_dto::*;

pub(crate) fn direction_key(direction: Direction) -> String {
    match direction {
        Direction::Pathogenic => "pathogenic",
        Direction::Benign => "benign",
    }
    .to_string()
}

pub(crate) fn step_name(id: &str) -> String {
    let words = id.replace('-', " ");
    let mut chars = words.chars();
    chars.next().map(|first| first.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

pub(crate) fn answer_label(answer: &str) -> String {
    let mut chars = answer.chars();
    chars.next().map(|first| first.to_uppercase().chain(chars).collect()).unwrap_or_default()
}

pub(crate) fn hint_note(rules: &RuleSet, hint: &Hint) -> String {
    let source = rules
        .source(&hint.source)
        .map(|s| s.citation.split('.').next().unwrap_or(&s.citation).trim())
        .unwrap_or(&hint.source);
    format!("{}: {} · {}", step_name(&hint.fact), answer_label(&hint.answer), source)
}

pub(crate) fn hint_dto(rules: &RuleSet, hint: &Hint) -> HintDto {
    HintDto {
        fact: hint.fact.clone(),
        answer: hint.answer.clone(),
        text: hint.text.clone(),
        source: hint.source.clone(),
        note: hint_note(rules, hint),
    }
}

pub(crate) fn reading_dto(r: &EvidenceReading) -> EvidenceReadingDto {
    EvidenceReadingDto {
        code: r.code.to_string(),
        published: strength_key(r.published),
        strength: strength_key(r.strength),
    }
}

fn cutoff_dto(c: &Cutoff) -> CutoffDto {
    CutoffDto { strength: strength_key(c.strength), at: c.at }
}

fn criterion_detail(rules: &RuleSet, c: &Criterion) -> CriterionDetailDto {
    let guides = c
        .guide
        .iter()
        .map(|g| GuideDetailDto {
            id: g.id.clone(),
            label: g.short.clone(),
            situation: g.situation.clone(),
            strength: g.strength.map(strength_key),
        })
        .collect();
    let gene_levels = c
        .gene_level
        .iter()
        .map(|g| GeneLevelDetailDto {
            id: g.id.clone(),
            label: g.short.clone(),
            situation: g.situation.clone(),
            steps: g.steps,
        })
        .collect();
    let sign = match c.direction {
        Direction::Pathogenic => 1,
        Direction::Benign => -1,
    };
    let points = c.allowed_strengths().into_iter().map(|strength| {
        let value = if c.discouraged { 0 } else { rules.magnitude(strength) * sign };
        (strength_key(strength), value)
    });
    CriterionDetailDto {
        points: points.collect(),
        code: c.code.clone(),
        direction: direction_key(c.direction),
        title: c.title.clone(),
        description: c.summary.clone(),
        strengths: c.allowed_strengths().into_iter().map(strength_key).collect(),
        default_strength: strength_key(c.strength),
        max_strength: c.max_strength.map(strength_key),
        original_strength: c.original_strength.map(strength_key),
        source: c.source.clone(),
        strength_source: c.strength_source_id().to_string(),
        discouraged: c.discouraged,
        note: c.note.clone(),
        guide_source: c.guide_source.clone(),
        gene_level_source: c.gene_level_source.clone(),
        guides,
        gene_levels,
    }
}

fn predictors_dto(rules: &RuleSet) -> Vec<PredictorTableDto> {
    rules
        .predictors
        .iter()
        .map(|p| PredictorTableDto {
            id: p.id.clone(),
            name: p.name.clone(),
            source: p.source.clone(),
            reference: p.reference.clone(),
            note: p.note.clone(),
            calibrated: p.calibrated.map(strength_key),
            min_score: p.min_score,
            max_score: p.max_score,
            eligibility: p.eligibility.clone(),
            pathogenic: p.pathogenic.iter().map(cutoff_dto).collect(),
            benign: p.benign.iter().map(cutoff_dto).collect(),
        })
        .collect()
}

fn locus_table_dto(rules: &RuleSet) -> Option<LocusTableDto> {
    rules.locus_evidence.as_ref().map(|l| LocusTableDto {
        source: l.source.clone(),
        cap_points: l.cap_points,
        yield_text_minimum: l.yield_text_minimum,
        homogeneity_text: l.homogeneity_text.clone(),
        notes: l.notes.clone(),
        pp4_yield: l.pp4_yield.iter().map(|y| YieldStepDto { at: y.at, points: y.points }).collect(),
        segregation: l
            .segregation
            .iter()
            .map(|s| SegregationKindDto {
                id: s.id.clone(),
                label: s.label.clone(),
                points_each: s.points_each,
                note: s.note.clone(),
            })
            .collect(),
    })
}

fn non_segregation_dto(rules: &RuleSet) -> Option<NonSegregationTableDto> {
    rules.non_segregation.as_ref().map(|n| NonSegregationTableDto {
        source: n.source.clone(),
        strength: strength_key(n.strength),
        situations: n
            .situations
            .iter()
            .map(|s| NonSegregationSituationDto {
                id: s.id.clone(),
                label: s.label.clone(),
                applies: s.applies,
                text: s.text.clone(),
            })
            .collect(),
    })
}

fn de_novo_dto(rules: &RuleSet) -> Option<DeNovoTableDto> {
    rules.de_novo.as_ref().map(|d| DeNovoTableDto {
        source: d.source.clone(),
        recessive_text: d.recessive_text.clone(),
        notes: d.notes.clone(),
        thresholds: d.thresholds.iter().map(cutoff_dto).collect(),
        phenotypes: d
            .phenotypes
            .iter()
            .map(|p| DeNovoPhenotypeDto {
                id: p.id.clone(),
                label: p.label.clone(),
                confirmed: p.confirmed,
                unconfirmed: p.unconfirmed,
                max_points: p.max_points,
            })
            .collect(),
    })
}

fn pm3_dto(rules: &RuleSet) -> Option<Pm3TableDto> {
    rules.pm3.as_ref().map(|p| Pm3TableDto {
        source: p.source.clone(),
        notes: p.notes.clone(),
        rows: p
            .rows
            .iter()
            .map(|r| Pm3RowDto { id: r.id.clone(), label: r.label.clone(), points: r.points, max_points: r.max_points })
            .collect(),
        thresholds: p.thresholds.iter().map(cutoff_dto).collect(),
    })
}

fn helper_tables(rules: &RuleSet) -> HelperTablesDto {
    let population = rules.population.as_ref().map(|p| PopulationTableDto {
        ba1_source: p.ba1_source.clone(),
        ba1_frequency: p.ba1_frequency,
        ba1_min_alleles: p.ba1_min_alleles,
        bs1_source: p.bs1_source.clone(),
        pm2_source: p.pm2_source.clone(),
        notes: p.notes.clone(),
    });
    let functional = rules.functional.as_ref().map(|f| FunctionalTableDto {
        source: f.source.clone(),
        controls_moderate_min: f.controls_moderate_min,
        pathogenic: f.pathogenic.iter().map(cutoff_dto).collect(),
        benign: f.benign.iter().map(cutoff_dto).collect(),
    });
    HelperTablesDto {
        population,
        predictors: predictors_dto(rules),
        functional,
        locus_evidence: locus_table_dto(rules),
        non_segregation: non_segregation_dto(rules),
        de_novo: de_novo_dto(rules),
        pm3: pm3_dto(rules),
    }
}

fn meta_dto(rules: &RuleSet, is_custom: bool) -> RuleMetaDto {
    let status = match rules.meta.status {
        ReviewStatus::Unverified => "unverified",
        ReviewStatus::Reviewed => "reviewed",
    };
    RuleMetaDto {
        id: rules.meta.id.clone(),
        name: rules.meta.name.clone(),
        version: rules.meta.version.clone(),
        status: status.to_string(),
        status_label: rules_status(rules),
        note: (!rules.meta.note.trim().is_empty()).then(|| rules.meta.note.clone()),
        is_custom,
    }
}

fn path_dto(rules: &RuleSet) -> Vec<ReviewStepDto> {
    rules
        .path
        .iter()
        .flatten()
        .map(|s| ReviewStepDto {
            id: s.id.clone(),
            name: step_name(&s.id),
            question: s.question.clone(),
            criteria: s.criteria.clone(),
            helper: s.helper.clone(),
            hints: s.hints.iter().map(|h| hint_dto(rules, h)).collect(),
        })
        .collect()
}

pub(crate) fn build_rules_bundle(rules: &RuleSet, is_custom: bool) -> RulesBundleDto {
    let sources = rules
        .sources
        .iter()
        .map(|s| SourceDto { id: s.id.clone(), citation: s.citation.clone(), doi: s.doi.clone(), url: s.url.clone() })
        .collect();
    let facts = rules
        .facts
        .iter()
        .map(|f| FactDto { id: f.id.clone(), question: f.question.clone(), answers: f.answers.clone() })
        .collect();
    let exclusive_pairs = rules
        .exclusive_pairs
        .iter()
        .map(|p| ExclusivePairDto {
            a: p.a.clone(),
            b: p.b.clone(),
            reason: p.reason.clone(),
            source: p.source.clone(),
            current_only: p.current_only,
        })
        .collect();
    let class_min_points = ClassMinPointsDto {
        pathogenic: rules.class_min_points.pathogenic,
        likely_pathogenic: rules.class_min_points.likely_pathogenic,
        vus: rules.class_min_points.vus,
        likely_benign: rules.class_min_points.likely_benign,
    };
    RulesBundleDto {
        meta: meta_dto(rules, is_custom),
        class_min_points,
        sources,
        criteria: rules.criteria.iter().map(|c| criterion_detail(rules, c)).collect(),
        facts,
        path: path_dto(rules),
        exclusive_pairs,
        helpers: helper_tables(rules),
    }
}
