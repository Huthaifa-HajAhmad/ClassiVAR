//! Plain-text status, reason and warning explanations matching ClassiVAR rules.

use classivar_core::rules::ReviewStatus;
use classivar_core::{Assessment, CaseFile, Class, Direction, GeneDecision, RuleSet, Strength, Warning};

/// Canonical snake_case key for a strength, matching `CaseFile` JSON.
pub fn strength_key(strength: Strength) -> String {
    match strength {
        Strength::Supporting => "supporting",
        Strength::Moderate => "moderate",
        Strength::Strong => "strong",
        Strength::VeryStrong => "very_strong",
        Strength::StandAlone => "stand_alone",
    }
    .to_string()
}

/// Full review status and rule version that must accompany every shown result.
pub fn rules_status(rules: &RuleSet) -> String {
    let meta = &rules.meta;
    match meta.status {
        ReviewStatus::Unverified => format!("UNVERIFIED rules v{}", meta.version),
        ReviewStatus::Reviewed => format!(
            "rules v{}, reviewed by {} on {}",
            meta.version,
            meta.reviewed_by.as_deref().unwrap_or("?"),
            meta.reviewed_on.as_deref().unwrap_or("?")
        ),
    }
}

/// Reasons explaining why the result was classified, lowered or withheld.
pub fn assessment_reasons(assessment: &Assessment) -> Vec<String> {
    if assessment.class().is_none() { withheld_reasons(assessment) } else { classified_reasons(assessment) }
}

fn withheld_reasons(assessment: &Assessment) -> Vec<String> {
    let mut reasons = Vec::new();
    if !assessment.has_evidence {
        let msg = if assessment.items.is_empty() {
            "No criterion counts yet. Apply at least one criterion to classify."
        } else {
            "Only discouraged criteria are applied; none count toward a new assessment."
        };
        reasons.push(msg.to_string());
    }
    if assessment.ba1_excluded() {
        reasons.push(
            "Class withheld: this variant is on ClinGen's BA1 exception list (July 2018), so BA1 must not be applied. Remove BA1 and score the rest of the evidence."
                .to_string(),
        );
    }
    for conflict in &assessment.conflicts {
        reasons
            .push(format!("Class withheld: {} and {} cannot both apply. {}", conflict.a, conflict.b, conflict.reason));
    }
    if assessment.both_sides_met && assessment.points_class != Class::Vus {
        reasons.push(
            "Class withheld: evidence meets both a pathogenic and a benign rule of the 2015 combining table (needs expert judgment)."
                .to_string(),
        );
    }
    for over in &assessment.combination_overuse {
        reasons.push(format!(
            "Class withheld: {} + {} are {} points together; the limit is {}. {}",
            over.a, over.b, over.points, over.max_points, over.reason
        ));
    }
    reasons
}

fn classified_reasons(assessment: &Assessment) -> Vec<String> {
    let mut reasons = Vec::new();
    if assessment.lowered_for_gene() {
        reasons.push(format!(
            "Lowered from {} to {} because the gene-disease link is not established (gene of uncertain significance, Richards 2015).",
            assessment.points_class.label(),
            Class::Vus.label()
        ));
    }
    let stand_alone = assessment
        .items
        .iter()
        .any(|i| i.counted && i.direction == Direction::Benign && i.strength == Strength::StandAlone);
    if stand_alone {
        reasons.push("Stand-alone benign evidence (BA1) fixes the class at Benign.".to_string());
    }
    if let Some(classic) = assessment.classic_class {
        let comparison = if assessment.frameworks_agree() == Some(true) {
            format!("The 2015 combining table also gives {}.", classic.label())
        } else {
            format!("The 2015 combining table gives {}; it differs from the points.", classic.label())
        };
        reasons.push(comparison);
    }
    reasons
}

/// Warnings from rule version differences, gene-disease status and scoring notes.
pub fn assessment_warnings(rules: &RuleSet, case: &CaseFile, assessment: &Assessment) -> Vec<String> {
    let mut warnings = Vec::new();
    if case.saved_with_other_rules(rules) {
        warnings.push(format!(
            "This case was saved with rules {} v{} and the engine uses {} v{}, so classes may differ from what you saw.",
            case.rule_set.id, case.rule_set.version, rules.meta.id, rules.meta.version
        ));
    }
    match case.gene_decision {
        GeneDecision::Established => {}
        GeneDecision::NotDecided => warnings.push(
            "The gene-disease link has not been confirmed. ACMG/AMP criteria assume this gene causes the disease."
                .to_string(),
        ),
        GeneDecision::NotEstablished => warnings.push(
            "The gene-disease link is marked doubtful (gene of uncertain significance): pathogenic results are shown as VUS, while benign criteria such as BS1, BS2, BS4 and BP5 still assume this gene causes this disease."
                .to_string(),
        ),
    }
    warnings.extend(assessment.warnings.iter().map(|w| warning_text(w, rules)));
    warnings
}

fn warning_text(warning: &Warning, rules: &RuleSet) -> String {
    match warning {
        Warning::ConflictingEvidence => {
            "Evidence points both ways. Check that each criterion really applies.".to_string()
        }
        Warning::Discouraged { code, note, counted } => format!(
            "{code} is no longer recommended by the experts. {}{}",
            if *counted {
                "It is counted here because this is an earlier record."
            } else {
                "It is listed but not counted."
            },
            note.as_deref().map(|n| format!(" {n}")).unwrap_or_default()
        ),
        Warning::StrengthChanged { code, from, to, reason } => {
            let why = match reason {
                Some(reason) => format!(" Reason: {reason}"),
                None if rules.magnitude(*to) > rules.magnitude(*from) => " No reason is recorded.".to_string(),
                None => String::new(),
            };
            format!("{code} strength changed from {} to {}.{why}", from.label(), to.label())
        }
        Warning::DoubleCounted { a, b, reason } => format!("{a} and {b} may count the same observation. {reason}"),
    }
}
