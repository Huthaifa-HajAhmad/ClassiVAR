use super::*;

fn rules() -> &'static RuleSet {
    RuleSet::builtin().expect("the built-in rules are valid")
}

fn hcm() -> DiseaseArchitecture {
    // Whiffin 2017, hypertrophic cardiomyopathy: 1 in 500, MYBPC3 c.1504C>T at most 2%, penetrance 0.5.
    DiseaseArchitecture {
        prevalence: 1.0 / 500.0,
        penetrance: 0.5,
        allelic_contribution: 0.02,
        genetic_contribution: 1.0,
    }
}

fn pcd() -> DiseaseArchitecture {
    // Whiffin 2017, primary ciliary dyskinesia: 1 in 10,000, DNAI1 9% of cases, IVS1+2_3insT 57% of them.
    DiseaseArchitecture {
        prevalence: 1.0 / 10_000.0,
        penetrance: 0.5,
        allelic_contribution: 0.57,
        genetic_contribution: 0.09,
    }
}

fn found(findings: &[PopulationFinding], code: &str) -> Option<Strength> {
    findings.iter().find(|f| f.code == code).and_then(|f| f.reading.as_ref()).map(|r| r.strength)
}

fn read(facts: PopulationFacts) -> Vec<PopulationFinding> {
    rules().read_population(&facts, false).expect("the built-in rules have a population table")
}

#[test]
fn the_maximum_credible_frequency_reproduces_the_papers_worked_examples() {
    let dominant = max_credible_frequency(Inheritance::AutosomalDominant, &hcm()).unwrap();
    assert!((dominant - 4.0e-5).abs() < 1e-12, "HCM: the paper says 4.0e-5, got {dominant}");
    let recessive = max_credible_frequency(Inheritance::AutosomalRecessive, &pcd()).unwrap();
    assert!((recessive - 2.42e-3).abs() < 5e-6, "PCD: the paper says 2.42e-3, got {recessive}");
    // No formula for X-linked or unknown inheritance, and no value outside 0-1.
    assert_eq!(max_credible_frequency(Inheritance::XLinked, &hcm()), None);
    assert_eq!(max_credible_frequency(Inheritance::Unknown, &hcm()), None);
    assert_eq!(
        max_credible_frequency(Inheritance::AutosomalDominant, &DiseaseArchitecture { penetrance: 0.0, ..hcm() }),
        None
    );
    assert_eq!(
        max_credible_frequency(Inheritance::AutosomalDominant, &DiseaseArchitecture { prevalence: 2.0, ..hcm() }),
        None
    );
}

#[test]
fn ba1_needs_more_than_five_percent_in_at_least_two_thousand_alleles() {
    let facts = |frequency, alleles| PopulationFacts {
        frequency: Some(frequency),
        alleles: Some(alleles),
        ..Default::default()
    };
    assert_eq!(found(&read(facts(0.06, 2000)), "BA1"), Some(Strength::StandAlone));
    assert_eq!(found(&read(facts(0.05, 50_000)), "BA1"), None, "0.05 itself is not above 0.05");
    let few = read(facts(0.2, 1999));
    assert_eq!(found(&few, "BA1"), None);
    assert!(few[0].why.contains("at least 2000"), "{}", few[0].why);
    // An expert panel's lower limit replaces 0.05.
    let gene = PopulationFacts { gene_ba1: Some(0.01), ..facts(0.02, 5000) };
    assert_eq!(found(&read(gene), "BA1"), Some(Strength::StandAlone));
}

#[test]
fn a_variant_on_the_exception_list_never_gets_ba1() {
    let facts = PopulationFacts { frequency: Some(0.3), alleles: Some(100_000), ..Default::default() };
    let findings = rules().read_population(&facts, true).unwrap();
    assert_eq!(found(&findings, "BA1"), None);
    assert!(findings[0].why.contains("exception list"));
}

#[test]
fn bs1_compares_the_filtering_frequency_with_the_maximum_credible_one() {
    let facts = |filtering| PopulationFacts {
        frequency: Some(1e-4),
        alleles: Some(100_000),
        filtering_frequency: filtering,
        inheritance: Some(Inheritance::AutosomalDominant),
        architecture: Some(hcm()),
        ..Default::default()
    };
    assert_eq!(found(&read(facts(Some(5e-5))), "BS1"), Some(Strength::Strong));
    assert_eq!(found(&read(facts(Some(4e-5))), "BS1"), Some(Strength::Strong), "at the limit counts, as in the paper");
    assert_eq!(found(&read(facts(Some(3e-5))), "BS1"), None);
    let shown = read(facts(Some(5e-5)));
    assert!(shown[1].why.contains("× ½") && shown[1].why.contains("Whiffin 2017"), "{}", shown[1].why);
    let asked = read(facts(None));
    assert!(asked[1].why.contains("filtering allele frequency"), "{}", asked[1].why);
    // Too common for BS1 also rules out PM2.
    assert_eq!(found(&read(facts(Some(5e-5))), "PM2"), None);
}

#[test]
fn pm2_is_absence_and_for_recessive_disease_only_a_gene_limit_counts() {
    let absent = PopulationFacts { absent: true, ..Default::default() };
    assert_eq!(found(&read(absent), "PM2"), Some(Strength::Supporting));
    let recessive = |gene_pm2| PopulationFacts {
        frequency: Some(5e-5),
        inheritance: Some(Inheritance::AutosomalRecessive),
        gene_pm2,
        ..Default::default()
    };
    let without = read(recessive(None));
    assert_eq!(found(&without, "PM2"), None);
    assert!(without[2].why.contains("no general number"), "{}", without[2].why);
    assert_eq!(found(&read(recessive(Some(1e-4))), "PM2"), Some(Strength::Supporting));
    assert_eq!(found(&read(recessive(Some(1e-5))), "PM2"), None);
    // Present in a dominant disease: not absent, so no PM2.
    let present = PopulationFacts {
        frequency: Some(1e-6),
        inheritance: Some(Inheritance::AutosomalDominant),
        ..Default::default()
    };
    assert_eq!(found(&read(present), "PM2"), None);
}

#[test]
fn a_panels_pm2_limit_counts_whatever_the_inheritance() {
    // The PTEN panel (dominant disease) uses PM2 below 0.00001: Mester 2018, Table 1.
    // Its example is PTEN c.50_51delAA, seen once in 246,272 alleles.
    let pten =
        |frequency, inheritance| PopulationFacts { frequency, inheritance, gene_pm2: Some(1e-5), ..Default::default() };
    let seen = Some(1. / 246_272.);
    for inheritance in [Some(Inheritance::AutosomalDominant), Some(Inheritance::XLinked), None] {
        assert_eq!(found(&read(pten(seen, inheritance)), "PM2"), Some(Strength::Supporting), "{inheritance:?}");
    }
    let above = read(pten(Some(2e-5), Some(Inheritance::AutosomalDominant)));
    assert_eq!(found(&above, "PM2"), None);
    assert!(above[2].why.contains("above the gene's own limit"), "{}", above[2].why);
}

#[test]
fn a_frequency_of_zero_is_pm2_only_when_absence_is_confirmed() {
    // Zero can also mean that nobody was tested at the site (allele number 0).
    for gene_pm2 in [None, Some(0.), Some(1e-5)] {
        let zero = PopulationFacts { frequency: Some(0.), alleles: Some(0), gene_pm2, ..Default::default() };
        let asked = read(zero);
        assert_eq!(found(&asked, "PM2"), None, "{gene_pm2:?}");
        assert!(asked[2].why.contains("well covered"), "{}", asked[2].why);
        assert_eq!(found(&read(PopulationFacts { absent: true, ..zero }), "PM2"), Some(Strength::Supporting));
    }
    let at_limit = PopulationFacts { frequency: Some(1e-5), gene_pm2: Some(1e-5), ..Default::default() };
    assert_eq!(found(&read(at_limit), "PM2"), Some(Strength::Supporting), "at the limit counts, as signed off");
}

#[test]
fn pm2_asks_for_a_frequency_instead_of_calling_the_variant_present() {
    let nothing = read(PopulationFacts::default());
    assert!(nothing[2].why.starts_with("Type the highest"), "{}", nothing[2].why);
}

#[test]
fn a_population_table_that_cannot_be_read_as_written_is_refused() {
    let builtin = super::super::BUILTIN;
    for (old, new) in [
        ("ba1_frequency = 0.05", "ba1_frequency = 5.0"),
        ("ba1_frequency = 0.05", "ba1_frequency = 1.0"),
        ("ba1_frequency = 0.05", "ba1_frequency = 0.0"),
        ("ba1_min_alleles = 2000", "ba1_min_alleles = 0"),
        ("bs1_source = \"whiffin2017\"", "bs1_source = \"nowhere\""),
    ] {
        assert!(builtin.contains(old), "{old}");
        assert!(RuleSet::parse(&builtin.replacen(old, new, 1)).is_err(), "{new} must be refused");
    }
}

#[test]
fn a_population_table_needs_each_of_its_three_criteria_as_written() {
    let known = rules().sources.iter().map(|s| s.id.as_str()).collect();
    let refused = |code: &str, change: fn(&mut crate::rules::Criterion)| {
        let mut changed = rules().clone();
        change(changed.criteria.iter_mut().find(|c| c.code == code).expect("a built-in criterion"));
        changed.check_population(&known).is_err()
    };
    assert!(rules().check_population(&known).is_ok());
    assert!(refused("BA1", |c| c.strength = Strength::Strong), "BA1 must be stand-alone");
    assert!(refused("BS1", |c| c.direction = crate::model::Direction::Pathogenic), "BS1 must be benign");
    assert!(refused("BS1", |c| c.discouraged = true), "BS1 must not be discouraged");
    assert!(refused("PM2", |c| c.direction = crate::model::Direction::Benign), "PM2 must be pathogenic");
    assert!(refused("PM2", |c| c.discouraged = true), "PM2 must not be discouraged");
}

#[test]
fn a_frequency_above_one_gives_no_evidence() {
    let facts = PopulationFacts {
        frequency: Some(1.5),
        filtering_frequency: Some(1.5),
        alleles: Some(200_000),
        gene_bs1: Some(0.01),
        ..Default::default()
    };
    assert!(read(facts).iter().all(|finding| finding.reading.is_none()));
}

#[test]
fn a_variant_that_meets_bs1_never_gets_pm2_as_well() {
    let facts = PopulationFacts {
        frequency: Some(3e-5),
        filtering_frequency: Some(2e-5),
        gene_bs1: Some(1e-5),
        gene_pm2: Some(1e-4),
        ..Default::default()
    };
    let findings = read(facts);
    assert_eq!(found(&findings, "BS1"), Some(Strength::Strong));
    assert_eq!(found(&findings, "PM2"), None);
}

#[test]
fn inconsistent_absent_with_nonzero_frequency_or_filtering_frequency_is_rejected() {
    let with_freq = PopulationFacts { absent: true, frequency: Some(0.06), alleles: Some(5000), ..Default::default() };
    let findings = read(with_freq);
    assert!(findings.iter().all(|f| f.reading.is_none()), "must not give any evidence for contradictory input");
    assert!(findings[2].why.contains("Absent") && findings[2].why.contains("nonzero"), "{}", findings[2].why);

    let with_faf = PopulationFacts {
        absent: true,
        filtering_frequency: Some(0.001),
        gene_bs1: Some(0.0001),
        ..Default::default()
    };
    let findings = read(with_faf);
    assert!(findings.iter().all(|f| f.reading.is_none()), "must not give any evidence for contradictory input");
    assert!(findings[1].why.contains("Absent") && findings[1].why.contains("nonzero"), "{}", findings[1].why);

    let with_zeros =
        PopulationFacts { absent: true, frequency: Some(0.0), filtering_frequency: Some(0.0), ..Default::default() };
    let findings = read(with_zeros);
    assert_eq!(found(&findings, "PM2"), Some(Strength::Supporting));
    assert_eq!(found(&findings, "BA1"), None);
    assert_eq!(found(&findings, "BS1"), None);
}

#[test]
fn invalid_gene_ba1_and_gene_bs1_thresholds_are_rejected_before_giving_evidence() {
    for bad in [0.0, -0.01, f64::NAN, f64::INFINITY, 1.5] {
        let ba1_facts =
            PopulationFacts { frequency: Some(0.1), alleles: Some(5000), gene_ba1: Some(bad), ..Default::default() };
        let findings = read(ba1_facts);
        assert_eq!(found(&findings, "BA1"), None, "gene_ba1={bad:?} must not give BA1");
        assert!(findings[0].why.contains("above 0"), "gene_ba1={bad:?}: {}", findings[0].why);

        let bs1_facts = PopulationFacts { filtering_frequency: Some(0.001), gene_bs1: Some(bad), ..Default::default() };
        let findings = read(bs1_facts);
        assert_eq!(found(&findings, "BS1"), None, "gene_bs1={bad:?} must not give BS1");
        assert!(findings[1].why.contains("above 0"), "gene_bs1={bad:?}: {}", findings[1].why);
    }

    for bad in [-0.01, f64::NAN, f64::INFINITY, 1.5] {
        let bad_pm2 = PopulationFacts {
            frequency: Some(0.0),
            inheritance: Some(Inheritance::AutosomalRecessive),
            gene_pm2: Some(bad),
            ..Default::default()
        };
        assert_eq!(found(&read(bad_pm2), "PM2"), None, "gene_pm2={bad:?} must not give PM2");
    }
}

#[test]
fn zero_or_invalid_architecture_reports_clearly_for_bs1() {
    let facts = PopulationFacts {
        filtering_frequency: Some(1e-4),
        inheritance: Some(Inheritance::AutosomalDominant),
        architecture: Some(DiseaseArchitecture { penetrance: 0.0, ..hcm() }),
        ..Default::default()
    };
    let findings = read(facts);
    assert_eq!(found(&findings, "BS1"), None);
    assert!(findings[1].why.contains("above 0"), "{}", findings[1].why);
}

#[test]
fn bs1_asks_for_the_disease_facts_when_no_formula_can_use_them() {
    let why = |inheritance, architecture| {
        read(PopulationFacts { inheritance: Some(inheritance), architecture, ..Default::default() })[1].why.clone()
    };
    // Valid numbers, but the paper gives no formula for X-linked disease.
    assert!(why(Inheritance::XLinked, Some(hcm())).starts_with("Give the disease's"));
    assert!(why(Inheritance::AutosomalDominant, None).starts_with("Give the disease's"));
}
