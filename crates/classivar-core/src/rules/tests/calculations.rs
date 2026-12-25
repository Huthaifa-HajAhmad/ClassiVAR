//! The calculations the program does, held against their descriptions in the rule file.

use super::*;
use crate::assess::{Applied, Counting};
use crate::condition::Inheritance;

#[test]
fn a_file_must_describe_every_calculation_once() {
    let mut value: toml::Table = BUILTIN.parse().unwrap();
    value["calculations"].as_array_mut().unwrap().pop();
    let error = RuleSet::parse(&value.to_string()).unwrap_err().to_string();
    assert!(error.contains("earlier_reports"), "{error}");
    value.remove("calculations").unwrap();
    assert!(RuleSet::parse(&value.to_string()).unwrap_err().to_string().contains("calculations"));
    assert!(edited("id = \"pm3_total\"", "id = \"a_new_calculation\"").is_err());
}

const DISEASE: DiseaseArchitecture =
    DiseaseArchitecture { prevalence: 0.01, penetrance: 0.25, allelic_contribution: 0.5, genetic_contribution: 0.81 };

/// The strength each of BA1, BS1 and PM2 gets from these facts.
fn population(facts: PopulationFacts) -> [Option<Strength>; 3] {
    let findings = RuleSet::builtin().unwrap().read_population(&facts, false).unwrap();
    [0, 1, 2].map(|i| findings[i].reading.as_ref().map(|reading| reading.strength))
}

fn near(value: Option<f64>, expected: f64) {
    assert!(value.is_some_and(|v| (v - expected).abs() < 1e-12), "{value:?} is not {expected}");
}

/// A new calculation does not compile here until it has its own case.
#[test]
fn the_program_does_what_each_described_calculation_says() {
    for calculation in &RuleSet::builtin().unwrap().calculations {
        match calculation.id {
            CalculationId::PopulationBa1
            | CalculationId::CredibleFrequencyDominant
            | CalculationId::CredibleFrequencyRecessive
            | CalculationId::PopulationBs1
            | CalculationId::PopulationPm2 => population_case(calculation.id),
            CalculationId::PredictorScore
            | CalculationId::FunctionalControls
            | CalculationId::FunctionalOddspath
            | CalculationId::StrengthLimit => reading_case(calculation.id),
            CalculationId::Pp1Points
            | CalculationId::Pp4SharedYield
            | CalculationId::LocusTotal
            | CalculationId::DeNovoTotal
            | CalculationId::Pm3Total => patient_case(calculation.id),
            CalculationId::GeneLevelSteps
            | CalculationId::CombinationLimit
            | CalculationId::DiscouragedCriteria
            | CalculationId::EarlierReports => scoring_case(calculation.id),
        }
    }
}

fn population_case(id: CalculationId) {
    let common = |frequency, alleles| PopulationFacts {
        frequency: Some(frequency),
        alleles: Some(alleles),
        ..Default::default()
    };
    match id {
        CalculationId::PopulationBa1 => {
            assert_eq!(population(common(0.051, 2000))[0], Some(Strength::StandAlone));
            assert_eq!(population(common(0.05, 2000))[0], None, "the limit itself is not above it");
            assert_eq!(population(common(0.051, 1999))[0], None);
            assert_eq!(
                population(PopulationFacts { gene_ba1: Some(0.01), ..common(0.02, 2000) })[0],
                Some(Strength::StandAlone)
            );
        }
        CalculationId::CredibleFrequencyDominant => {
            near(max_credible_frequency(Inheritance::AutosomalDominant, &DISEASE), 0.01 * 0.5 * 0.5 / 0.25);
            assert_eq!(max_credible_frequency(Inheritance::XLinked, &DISEASE), None);
        }
        CalculationId::CredibleFrequencyRecessive => {
            // 0.1 (root of the prevalence) x 0.5 x 0.9 (root of the gene share) / 0.5 (root of the penetrance).
            near(max_credible_frequency(Inheritance::AutosomalRecessive, &DISEASE), 0.09);
        }
        CalculationId::PopulationBs1 => {
            let filtering = |value| PopulationFacts {
                filtering_frequency: Some(value),
                inheritance: Some(Inheritance::AutosomalDominant),
                architecture: Some(DISEASE),
                ..Default::default()
            };
            assert_eq!(population(filtering(0.01))[1], Some(Strength::Strong), "at the limit counts");
            assert_eq!(population(filtering(0.0099))[1], None);
            assert_eq!(population(PopulationFacts { gene_bs1: Some(0.02), ..filtering(0.01) })[1], None);
        }
        CalculationId::PopulationPm2 => {
            let rare = |frequency| PopulationFacts { frequency: Some(frequency), ..Default::default() };
            let absent = PopulationFacts { absent: true, ..Default::default() };
            assert_eq!(population(absent)[2], Some(Strength::Supporting));
            assert_eq!(population(rare(0.0))[2], None, "zero alone may mean that nobody was tested");
            assert_eq!(population(rare(0.00001))[2], None);
            assert_eq!(
                population(PopulationFacts { gene_pm2: Some(0.00001), ..rare(0.00001) })[2],
                Some(Strength::Supporting)
            );
        }
        _ => unreachable!("not a population calculation"),
    }
}

fn reading_case(id: CalculationId) {
    let rules = RuleSet::builtin().unwrap();
    let assay = |pathogenic_controls, benign_controls, experimental_controls| {
        let assay = AssayValidation { experimental_controls, pathogenic_controls, benign_controls };
        rules.read_functional_controls(true, assay).map(|reading| reading.strength)
    };
    match id {
        CalculationId::PredictorScore => {
            let revel = rules.predictor("revel").unwrap();
            let (pathogenic, benign) = (revel.pathogenic[0], revel.benign[0]);
            assert_eq!(rules.read_predictor("revel", pathogenic.at).unwrap().published, pathogenic.strength);
            assert_eq!(rules.read_predictor("revel", benign.at).unwrap().published, benign.strength);
            assert_eq!(rules.read_predictor("revel", (pathogenic.at + benign.at) / 2.0), None);
        }
        CalculationId::FunctionalControls => {
            assert_eq!(assay(10, 1, true), Some(Strength::Moderate));
            assert_eq!(assay(9, 1, true), Some(Strength::Supporting));
            assert_eq!(assay(20, 0, true), Some(Strength::Supporting));
            assert_eq!(assay(10, 1, false), None);
        }
        CalculationId::FunctionalOddspath => {
            assert_eq!(rules.read_oddspath(2.1), None, "the limit itself is not beyond it");
            assert_eq!(rules.read_oddspath(2.11).unwrap().strength, Strength::Supporting);
            assert_eq!(rules.read_oddspath(0.47).unwrap().code, "BS3");
        }
        CalculationId::StrengthLimit => {
            let reading = rules.reading("BP4", Strength::VeryStrong).unwrap();
            assert_eq!((reading.published, reading.strength), (Strength::VeryStrong, Strength::Strong));
        }
        _ => unreachable!("not a score or assay calculation"),
    }
}

fn patient_case(id: CalculationId) {
    let rules = RuleSet::builtin().unwrap();
    match id {
        CalculationId::Pp1Points => assert_eq!(rules.pp1_points("recessive-unaffected", 3), Some(1.2)),
        CalculationId::Pp4SharedYield => {
            assert_eq!(rules.pp4_points(95.8, 2), Some(2.5), "the paper's own example");
            assert_eq!(rules.pp4_points(19.0, 1), None);
        }
        CalculationId::LocusTotal => {
            let capped = rules.read_locus(4.0, 5.0, true).unwrap();
            assert_eq!((capped.sum, capped.total, capped.capped), (9.0, 5.0, true));
            // Three points have no PP4-only choice, so the next lower band with one is offered.
            let only_pp4 = rules.read_locus(0.0, 3.0, false).unwrap().choices;
            assert_eq!((only_pp4.len(), only_pp4[0].pp1, only_pp4[0].pp4), (1, None, Some(Strength::Moderate)));
        }
        CalculationId::DeNovoTotal => {
            // Row 1 gives 2 x 2 points. Row 3 would give 2, but adds at most 1.
            let counts = [(2, 0), (0, 0), (4, 0), (0, 0)];
            let total = rules.read_de_novo(&counts, false).unwrap();
            assert_eq!((total.points, total.evidence.unwrap().strength), (5.0, Strength::VeryStrong));
            assert_eq!(rules.read_de_novo(&counts, true).unwrap().evidence.unwrap().strength, Strength::Strong);
        }
        CalculationId::Pm3Total => {
            let table = rules.pm3.as_ref().unwrap();
            let limited = table.rows.iter().position(|row| row.max_points.is_some()).unwrap();
            let counts: Vec<u32> = (0..table.rows.len()).map(|i| if i == limited { 100 } else { 0 }).collect();
            assert_eq!(Some(rules.read_pm3(&counts).unwrap().points), table.rows[limited].max_points);
        }
        _ => unreachable!("not a patient or family calculation"),
    }
}

fn scoring_case(id: CalculationId) {
    let rules = RuleSet::builtin().unwrap();
    match id {
        CalculationId::GeneLevelSteps => {
            let pvs1 = rules.criterion("PVS1").unwrap();
            let guide = pvs1.guide.iter().find(|g| g.strength == Some(Strength::VeryStrong)).unwrap();
            let one_lower = pvs1.gene_level.iter().find(|level| level.steps == Some(1)).unwrap();
            let not_used = pvs1.gene_level.iter().find(|level| level.steps.is_none()).unwrap();
            assert_eq!(pvs1.strength_for(&guide.id, Some(&one_lower.id)), Some(Strength::Strong));
            assert_eq!(pvs1.strength_for(&guide.id, Some(&not_used.id)), None);
        }
        CalculationId::CombinationLimit => {
            let class =
                |pp4| rules.assess(&[Applied::new("PP1", Strength::Strong), Applied::new("PP4", pp4)]).unwrap().class();
            assert!(class(Strength::Supporting).is_some(), "at the limit is allowed");
            assert_eq!(class(Strength::Moderate), None);
        }
        CalculationId::DiscouragedCriteria => {
            let pp5 = [Applied::new("PP5", Strength::Supporting)];
            assert_eq!(rules.assess(&pp5).unwrap().total_points, 0);
            assert_eq!(rules.assess_as(&pp5, Counting::AsRecorded).unwrap().total_points, 1);
        }
        CalculationId::EarlierReports => {
            let pm2 = [Applied::new("PM2", Strength::Moderate)];
            assert!(rules.assess(&pm2).is_err());
            assert_eq!(rules.assess_as(&pm2, Counting::AsRecorded).unwrap().total_points, 2);
            assert_eq!(crate::carry_forward(rules, &pm2).0[0].strength, Strength::Supporting);
        }
        _ => unreachable!("not a scoring calculation"),
    }
}
