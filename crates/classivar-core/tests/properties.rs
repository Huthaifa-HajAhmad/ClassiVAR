//! Property tests: facts that must hold for any evidence, checked on random evidence
//! built from the real rules. The random numbers repeat, so a failure repeats too.
//! Set `CLASSIVAR_TEST_SEED` to a number to try other evidence; the scheduled run does.

use classivar_core::{
    Applied, AssessError, CaseFile, Class, Counting, Criterion, Direction, GeneDecision, RuleSet, Strength, TodayLimits,
};

fn setting(name: &str, otherwise: u64) -> u64 {
    let value = std::env::var(name).map_or(otherwise, |text| text.parse().expect("a whole number"));
    println!("{name}={value}");
    value
}

struct Rng(u64);

impl Rng {
    fn new(test: u64) -> Self {
        Self(test ^ setting("CLASSIVAR_TEST_SEED", 0))
    }

    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    fn index(&mut self, len: usize) -> usize {
        (self.next_u64() % len as u64) as usize
    }

    fn shuffle<T>(&mut self, slice: &mut [T]) {
        for i in (1..slice.len()).rev() {
            let j = self.index(i + 1);
            slice.swap(i, j);
        }
    }
}

fn valid_applied(c: &Criterion, rng: &mut Rng, recorded: bool) -> Applied {
    if !c.guide.is_empty() && !c.gene_level.is_empty() {
        let mut options = Vec::new();
        for g in &c.guide {
            for gl in &c.gene_level {
                if let Some(s) = c.strength_for(&g.id, Some(&gl.id)) {
                    options.push((s, g.id.as_str(), gl.id.as_str()));
                }
            }
        }
        let (s, sit, gl) = options[rng.index(options.len())];
        return Applied::guided(&c.code, s, sit).with_gene_level(gl);
    }
    if !c.guide.is_empty() {
        let options: Vec<_> = c.guide.iter().filter_map(|g| g.strength.map(|s| (s, g.id.as_str()))).collect();
        let (s, sit) = options[rng.index(options.len())];
        return Applied::guided(&c.code, s, sit);
    }
    let strengths = if recorded { c.recorded_strengths() } else { c.allowed_strengths() };
    let s = strengths[rng.index(strengths.len())];
    Applied::new(&c.code, s)
}

fn sample_applied(rules: &RuleSet, rng: &mut Rng, max_len: usize, recorded: bool) -> Vec<Applied> {
    let mut indices: Vec<usize> = (0..rules.criteria.len()).collect();
    rng.shuffle(&mut indices);
    let len = rng.index(max_len + 1);
    indices.into_iter().take(len).map(|i| valid_applied(&rules.criteria[i], rng, recorded)).collect()
}

#[test]
fn scoring_is_independent_of_criterion_order() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0x1357_2468_ace0_bdf1);
    for case_idx in 0..100 {
        let applied = sample_applied(rules, &mut rng, 10, false);
        let mut shuffled = applied.clone();
        rng.shuffle(&mut shuffled);
        let limits = TodayLimits {
            gene: if case_idx % 3 == 0 { GeneDecision::NotEstablished } else { GeneDecision::Established },
            on_ba1_exception_list: case_idx % 5 == 0,
        };
        let a = rules.assess_today(&applied, limits).unwrap();
        let b = rules.assess_today(&shuffled, limits).unwrap();
        assert_eq!(a.has_evidence, b.has_evidence, "case {case_idx}");
        assert_eq!(a.pathogenic_points, b.pathogenic_points, "case {case_idx}");
        assert_eq!(a.benign_points, b.benign_points, "case {case_idx}");
        assert_eq!(a.total_points, b.total_points, "case {case_idx}");
        assert_eq!(a.total_points, a.pathogenic_points + a.benign_points);
        assert!(a.pathogenic_points >= 0 && a.benign_points <= 0);
        assert_eq!(a.points_class, b.points_class, "case {case_idx}");
        assert_eq!(a.classic_class, b.classic_class, "case {case_idx}");
        assert_eq!(a.both_sides_met, b.both_sides_met, "case {case_idx}");
        assert_eq!(a.class(), b.class(), "case {case_idx}");
        assert_eq!(a.conflicts.len(), b.conflicts.len(), "case {case_idx}");
        assert_eq!(a.combination_overuse.len(), b.combination_overuse.len(), "case {case_idx}");
        assert_eq!(a.to_upgrade, b.to_upgrade, "case {case_idx}");
        assert_eq!(a.to_downgrade, b.to_downgrade, "case {case_idx}");
        assert_eq!(a.vus_tier, b.vus_tier, "case {case_idx}");
    }
}

#[test]
fn more_evidence_for_one_side_never_moves_the_class_to_the_other() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0x5ca1_ab1e_0dd5_eed5);
    let (mut compared, mut withheld) = (0, 0);
    for case_idx in 0..setting("CLASSIVAR_TEST_ROUNDS", 5_000) {
        let mut applied = sample_applied(rules, &mut rng, 7, false);
        let earlier = rules.assess(&applied).unwrap();
        let unused: Vec<_> = rules.criteria.iter().filter(|c| applied.iter().all(|a| a.code != c.code)).collect();
        let added = unused[rng.index(unused.len())];
        applied.push(valid_applied(added, &mut rng, false));
        let after = rules.assess(&applied).unwrap();
        // The class that the points alone give must move the right way, also while it is withheld.
        match added.direction {
            Direction::Pathogenic => {
                assert!(after.points_class >= earlier.points_class, "case {case_idx}: {applied:?}")
            }
            Direction::Benign => assert!(after.points_class <= earlier.points_class, "case {case_idx}: {applied:?}"),
        }
        // Contradictions and broken limits do not disappear when evidence is added.
        if !earlier.conflicts.is_empty() || !earlier.combination_overuse.is_empty() {
            assert_eq!(after.class(), None, "case {case_idx}: {applied:?}");
        }
        if earlier.both_sides_met {
            assert!(after.both_sides_met, "case {case_idx}: {applied:?}");
        }
        if after.class().is_none() {
            withheld += 1;
            let reason = !after.has_evidence
                || !after.conflicts.is_empty()
                || !after.combination_overuse.is_empty()
                || (after.both_sides_met && after.points_class != Class::Vus);
            assert!(reason, "case {case_idx}: no class and no reason, {applied:?}");
        }
        // With no class on one side there is no pair of classes to compare.
        let (Some(before), Some(after)) = (earlier.class(), after.class()) else { continue };
        compared += 1;
        match added.direction {
            Direction::Pathogenic => assert!(after >= before, "case {case_idx}: {before:?} to {after:?}, {applied:?}"),
            Direction::Benign => assert!(after <= before, "case {case_idx}: {before:?} to {after:?}, {applied:?}"),
        }
    }
    assert!(compared > 1_000, "only {compared} cases had a class before and after");
    assert!(withheld > 100, "only {withheld} cases had their class withheld");
}

#[test]
fn duplicate_criteria_are_always_rejected() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0x2468_1357_9bdf_0246);
    for case_idx in 0..80 {
        let mut applied = sample_applied(rules, &mut rng, 8, case_idx % 2 != 0);
        if applied.is_empty() {
            applied.push(valid_applied(&rules.criteria[0], &mut rng, false));
        }
        let pick = applied[rng.index(applied.len())].clone();
        let dup_code = pick.code.clone();
        let pos = rng.index(applied.len() + 1);
        applied.insert(pos, pick);
        let counting = if case_idx % 2 == 0 { Counting::Current } else { Counting::AsRecorded };
        let err = rules.assess_as(&applied, counting).unwrap_err();
        assert_eq!(err, AssessError::DuplicateCriterion(dup_code), "case {case_idx}");
    }
}

#[test]
fn withheld_states_never_show_a_class_or_next_class_hints() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0xdead_beef_cafe_babe);

    let empty = rules.assess(&[]).unwrap();
    assert_eq!((empty.has_evidence, empty.class(), empty.to_upgrade, empty.to_downgrade), (false, None, None, None));

    let discouraged = [Applied::new("PP5", Strength::Supporting), Applied::new("BP6", Strength::Supporting)];
    let only_discouraged = rules.assess(&discouraged).unwrap();
    assert!(!only_discouraged.has_evidence);
    assert_eq!(only_discouraged.class(), None);

    for pair in &rules.exclusive_pairs {
        let mut applied = vec![
            valid_applied(rules.criterion(&pair.a).unwrap(), &mut rng, false),
            valid_applied(rules.criterion(&pair.b).unwrap(), &mut rng, false),
        ];
        applied.extend(
            sample_applied(rules, &mut rng, 4, false).into_iter().filter(|x| x.code != pair.a && x.code != pair.b),
        );
        let res = rules.assess(&applied).unwrap();
        assert!(!res.conflicts.is_empty(), "{} vs {}", pair.a, pair.b);
        assert_eq!((res.class(), res.classic_class, res.to_upgrade, res.to_downgrade), (None, None, None, None));
    }

    for cap in &rules.combination_caps {
        let ca = rules.criterion(&cap.a).unwrap();
        let cb = rules.criterion(&cap.b).unwrap();
        let sa = *ca.allowed_strengths().last().unwrap();
        let sb = *cb.allowed_strengths().last().unwrap();
        if rules.magnitude(sa) + rules.magnitude(sb) > cap.max_points {
            let res = rules.assess(&[Applied::new(&cap.a, sa), Applied::new(&cap.b, sb)]).unwrap();
            assert!(!res.combination_overuse.is_empty(), "{} + {}", cap.a, cap.b);
            assert_eq!((res.class(), res.to_upgrade, res.to_downgrade), (None, None, None));
        }
    }
}

#[test]
fn both_sides_met_and_ba1_exception_withhold_the_class() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0xface_b00c_1234_5678);
    for _ in 0..80 {
        let mut applied = sample_applied(rules, &mut rng, 6, false);
        if !applied.iter().any(|a| a.code == "BA1") {
            applied.push(Applied::new("BA1", Strength::StandAlone));
        }
        let normal = rules.assess_today(&applied, TodayLimits::default()).unwrap();
        if normal.both_sides_met && normal.points_class != Class::Vus {
            assert_eq!((normal.class(), normal.to_upgrade, normal.to_downgrade), (None, None, None));
        }
        let ba1_list = TodayLimits { gene: GeneDecision::Established, on_ba1_exception_list: true };
        let excluded = rules.assess_today(&applied, ba1_list).unwrap();
        assert!(excluded.ba1_excluded());
        assert_eq!(
            (excluded.class(), excluded.to_upgrade, excluded.to_downgrade, excluded.vus_tier.as_deref()),
            (None, None, None, None)
        );
    }
}

#[test]
fn gene_limits_lower_only_pathogenic_classes_to_vus_and_keep_points() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0x9876_5432_10fe_dcba);
    let gus_limits = TodayLimits { gene: GeneDecision::NotEstablished, on_ba1_exception_list: false };
    for case_idx in 0..100 {
        let applied = sample_applied(rules, &mut rng, 8, false);
        let base = rules.assess_today(&applied, TodayLimits::default()).unwrap();
        let gus = rules.assess_today(&applied, gus_limits).unwrap();
        assert_eq!(
            (base.pathogenic_points, base.benign_points, base.total_points),
            (gus.pathogenic_points, gus.benign_points, gus.total_points),
            "case {case_idx}"
        );
        match base.class() {
            Some(c) if c > Class::Vus => {
                assert_eq!(gus.class(), Some(Class::Vus), "case {case_idx}");
                assert!(gus.lowered_for_gene(), "case {case_idx}");
                assert!(gus.to_upgrade.as_ref().is_none_or(|n| n.class <= Class::Vus), "case {case_idx}");
            }
            other => {
                assert_eq!(gus.class(), other, "case {case_idx}");
                assert!(!gus.lowered_for_gene(), "case {case_idx}");
            }
        }
    }
}

#[test]
fn case_json_roundtrip_preserves_data_and_rescoring() {
    let rules = RuleSet::builtin().unwrap();
    let mut rng = Rng::new(0x0bad_c0de_f00d_cafe);
    let decisions = [GeneDecision::NotDecided, GeneDecision::Established, GeneDecision::NotEstablished];
    // Preserve the published RYR1 panel records while varying only the draft assessment.
    let seed = include_str!("../../../fuzz/corpus/case_json/minimal.json");
    let mut case = CaseFile::from_json(seed, rules).unwrap();
    for case_idx in 0..40 {
        case.today = sample_applied(rules, &mut rng, 6, false);
        case.gene_decision = decisions[case_idx % decisions.len()];
        case.comparison_record = [None, Some(0), Some(1)][case_idx % 3];
        let json = case.to_json();
        let reopened = CaseFile::from_json(&json, rules).unwrap();
        assert_eq!(reopened, case, "case {case_idx}");
        assert_eq!(rules.assess(&reopened.today), rules.assess(&case.today));
        for (a, b) in reopened.records.iter().zip(&case.records) {
            assert_eq!(
                rules.assess_as(&a.criteria, Counting::AsRecorded),
                rules.assess_as(&b.criteria, Counting::AsRecorded)
            );
        }
    }
}
