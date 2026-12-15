//! Decision impact: which open review questions could change today's class, or
//! withhold it, when each one is added alone to today's evidence.
//!
//! Every answer comes from the engine (`assess_today`), with the same limits the
//! screen uses. Nothing here applies evidence or picks a criterion for the curator.
//! A tested strength is only a question ("what if"), not a reading of any data.

use classivar_core::case::ReviewState;
use classivar_core::{Applied, Assessment, Class, Criterion, Direction, RuleSet, Strength, TodayLimits};

/// What a tested strength would do to the class shown today.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum Effect {
    /// The class would become this one. It is never the class shown today.
    Class(Class),
    /// No class would be shown. The text is the engine's reason.
    Withheld(String),
}

/// One strength tested for a question, added alone to today's evidence.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Hypothesis {
    pub strength: Strength,
    /// Signed points: plus for pathogenic evidence, minus for benign.
    pub points: i32,
    pub effect: Effect,
}

/// An open question that changes the class, or withholds it, at one or more strengths.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct ImpactQuestion {
    pub code: String,
    pub title: String,
    pub direction: Direction,
    pub hypotheses: Vec<Hypothesis>,
}

/// The comparison with the class shown today.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Impacts {
    pub baseline: Class,
    /// In rule-file order. This is not a ranking of likelihood or importance.
    pub questions: Vec<ImpactQuestion>,
    /// Open questions this view cannot ask without a gene-level or strength-guide answer.
    pub untested: Vec<String>,
}

/// The open questions: criteria not yet reviewed or deferred. Discouraged criteria are
/// reference only, and a criterion already decided is not asked again.
pub(super) fn open_questions(rules: &RuleSet, state: impl Fn(&str) -> ReviewState) -> Vec<&Criterion> {
    rules
        .criteria
        .iter()
        .filter(|c| !c.discouraged && matches!(state(&c.code), ReviewState::NotYetReviewed | ReviewState::Deferred))
        .collect()
}

/// Tests each question alone against today's evidence and limits. Returns `None` when
/// today's class is not shown (no evidence, or withheld), so no class is compared then.
/// A scoring error also gives `None`; the screen shows that error on its own.
pub(super) fn impacts(
    rules: &RuleSet,
    today: &[Applied],
    limits: TodayLimits,
    questions: &[&Criterion],
) -> Option<Impacts> {
    let baseline = rules.assess_today(today, limits).ok()?.class()?;
    let mut out = Impacts { baseline, questions: Vec::new(), untested: Vec::new() };
    for criterion in questions {
        let Some(hypotheses) = test_question(rules, today, limits, criterion, baseline) else {
            out.untested.push(criterion.code.clone());
            continue;
        };
        if !hypotheses.is_empty() {
            out.questions.push(ImpactQuestion {
                code: criterion.code.clone(),
                title: criterion.title.clone(),
                direction: criterion.direction,
                hypotheses,
            });
        }
    }
    Some(out)
}

/// Each strength the rules allow, added alone, where it changes the class or withholds it.
/// `None` when the question needs an answer this view does not give: a gene-level or
/// strength-guide answer (the guide choice is not offered here), or an assessment the engine refuses.
fn test_question(
    rules: &RuleSet,
    today: &[Applied],
    limits: TodayLimits,
    criterion: &Criterion,
    baseline: Class,
) -> Option<Vec<Hypothesis>> {
    if !criterion.gene_level.is_empty() || !criterion.guide.is_empty() {
        return None;
    }
    let sign = if criterion.direction == Direction::Benign { -1 } else { 1 };
    let mut found = Vec::new();
    for strength in criterion.allowed_strengths() {
        let mut list = today.to_vec();
        list.push(Applied::new(criterion.code.clone(), strength));
        let result = rules.assess_today(&list, limits).ok()?;
        if let Some(effect) = effect(&result, baseline) {
            found.push(Hypothesis { strength, points: sign * rules.magnitude(strength), effect });
        }
    }
    Some(found)
}

/// What a hypothetical result changes, if anything: another class, or no class at all.
fn effect(result: &Assessment, baseline: Class) -> Option<Effect> {
    match result.class() {
        Some(class) => (class != baseline).then_some(Effect::Class(class)),
        None => Some(Effect::Withheld(withheld_reason(result))),
    }
}

/// Why the engine shows no class, in the engine's own words where it gives them.
pub(in crate::view::panels) fn withheld_reason(result: &Assessment) -> String {
    if let Some(conflict) = result.conflicts.first() {
        return format!("{} and {} cannot both apply. {}", conflict.a, conflict.b, conflict.reason);
    }
    if let Some(overuse) = result.combination_overuse.first() {
        return overuse.reason.clone();
    }
    if result.both_sides_met {
        return "The evidence would meet both sides of the 2015 table, so expert judgment is needed.".into();
    }
    if result.ba1_excluded() {
        return "BA1 counts for a variant on the BA1 exception list.".into();
    }
    "The class would be withheld.".into()
}

#[cfg(test)]
mod tests {
    use classivar_core::case::ReviewState;
    use classivar_core::{Applied, Class, Direction, GeneDecision, RuleSet, Strength, TodayLimits};

    use super::{Effect, Hypothesis, impacts, open_questions};

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    fn criteria(codes: &[&str]) -> Vec<&'static classivar_core::Criterion> {
        codes.iter().map(|code| rules().criterion(code).expect("a known code")).collect()
    }

    /// PM2, PP3, PP4 at Supporting and PM5 at Moderate: 1 + 1 + 1 + 2 = 5 points, which is VUS.
    fn vus_evidence() -> Vec<Applied> {
        vec![
            Applied::new("PM2", Strength::Supporting),
            Applied::new("PP3", Strength::Supporting),
            Applied::new("PP4", Strength::Supporting),
            Applied::new("PM5", Strength::Moderate),
        ]
    }

    /// PS3 at Strong, PM2 and PP3 at Supporting: 4 + 1 + 1 = 6 points, which is Likely pathogenic.
    fn likely_pathogenic_evidence() -> Vec<Applied> {
        vec![
            Applied::new("PS3", Strength::Strong),
            Applied::new("PM2", Strength::Supporting),
            Applied::new("PP3", Strength::Supporting),
        ]
    }

    #[test]
    fn a_question_that_would_raise_the_class_is_listed_with_its_points() {
        let found = impacts(rules(), &vus_evidence(), TodayLimits::default(), &criteria(&["PS3"]))
            .expect("VUS is shown, so it is compared");
        assert_eq!(found.baseline, Class::Vus);
        let question = &found.questions[0];
        assert_eq!(question.code, "PS3");
        assert_eq!(question.direction, Direction::Pathogenic);
        assert!(question.hypotheses.contains(&Hypothesis {
            strength: Strength::Strong,
            points: 4,
            effect: Effect::Class(Class::LikelyPathogenic),
        }));
    }

    #[test]
    fn a_question_that_cannot_change_the_class_is_not_listed() {
        // BP1 is at most Supporting: one point of benign evidence leaves 4 points, still VUS.
        let found = impacts(rules(), &vus_evidence(), TodayLimits::default(), &criteria(&["BP1"]))
            .expect("VUS is shown, so it is compared");
        assert!(found.questions.is_empty());
        assert!(found.untested.is_empty());
    }

    #[test]
    fn a_stand_alone_benign_question_that_withholds_the_class_says_so() {
        // BA1 alone would give Benign, but 6 pathogenic points already meet Likely pathogenic, so
        // the engine withholds the class rather than choosing one.
        let found = impacts(rules(), &likely_pathogenic_evidence(), TodayLimits::default(), &criteria(&["BA1"]))
            .expect("Likely pathogenic is shown, so it is compared");
        assert_eq!(found.baseline, Class::LikelyPathogenic);
        let hypothesis = &found.questions[0].hypotheses[0];
        assert_eq!(hypothesis.strength, Strength::StandAlone);
        assert_eq!(hypothesis.points, -8);
        assert!(matches!(hypothesis.effect, Effect::Withheld(_)));
    }

    #[test]
    fn a_doubtful_gene_link_keeps_a_pathogenic_question_from_changing_the_shown_class() {
        // Under a doubtful gene link a pathogenic class is shown as VUS, so PS3 cannot change it.
        let limits = TodayLimits { gene: GeneDecision::NotEstablished, on_ba1_exception_list: false };
        let found = impacts(rules(), &vus_evidence(), limits, &criteria(&["PS3"])).expect("VUS is shown");
        assert!(found.questions.is_empty());
    }

    #[test]
    fn a_benign_question_on_the_ba1_exception_list_withholds_the_class() {
        let limits = TodayLimits { gene: GeneDecision::Established, on_ba1_exception_list: true };
        let found = impacts(rules(), &vus_evidence(), limits, &criteria(&["BA1"])).expect("VUS is shown");
        assert!(matches!(found.questions[0].hypotheses[0].effect, Effect::Withheld(_)));
    }

    #[test]
    fn a_question_that_needs_a_gene_level_answer_is_not_tested() {
        let found = impacts(rules(), &vus_evidence(), TodayLimits::default(), &criteria(&["PVS1"])).expect("VUS");
        assert!(found.questions.is_empty());
        assert_eq!(found.untested, ["PVS1"]);
    }

    #[test]
    fn no_class_is_compared_without_a_shown_class() {
        assert!(impacts(rules(), &[], TodayLimits::default(), &criteria(&["PS3"])).is_none(), "no evidence");
        let mut withheld = likely_pathogenic_evidence();
        withheld.push(Applied::new("BA1", Strength::StandAlone));
        assert!(impacts(rules(), &withheld, TodayLimits::default(), &criteria(&["PS3"])).is_none(), "withheld");
    }

    #[test]
    fn only_open_questions_are_asked_and_discouraged_criteria_are_skipped() {
        let open = open_questions(rules(), |code| match code {
            "PS3" => ReviewState::Applied,
            "BA1" => ReviewState::DoesNotApply,
            "PM2" => ReviewState::Deferred,
            // BP6 is discouraged, so it is skipped even though its state says not yet reviewed.
            _ => ReviewState::NotYetReviewed,
        });
        let codes: Vec<&str> = open.iter().map(|c| c.code.as_str()).collect();
        assert!(codes.contains(&"PM2"), "deferred questions stay open");
        assert!(codes.contains(&"PP4"), "not yet reviewed questions are asked");
        assert!(!codes.contains(&"PS3"), "applied is decided");
        assert!(!codes.contains(&"BA1"), "does not apply is decided");
        assert!(!codes.contains(&"BP6"), "discouraged criteria are reference only");
    }
}
