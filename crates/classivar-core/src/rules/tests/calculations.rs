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
            CalculationId::PopulationGroup
            | CalculationId::PopulationBa1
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
        CalculationId::PopulationGroup => {
            let count = |id: &str, observed, tested| GroupCount { id: id.into(), observed, tested };
            let counts =
                [count("afr", 40, 2000), count("nfe", 30, 2000), count("sas", 100, 1999), count("fin", 900, 2000)];
            let read = RuleSet::builtin().unwrap().continental_frequency(&counts).unwrap();
            assert_eq!((read.highest.observed, read.highest.frequency), (40, 0.02));
            assert_eq!((read.too_small.unwrap().observed, read.observed_elsewhere), (100, 900));
        }
        CalculationId::PopulationBa1 => {
            assert_eq!(population(common(0.051, 2000))[0], Some(Strength::StandAlone));
            assert_eq!(population(common(0.05, 2000))[0], None, "the limit itself is not above it");
            assert_eq!(population(common(0.051, 1999))[0], None);
            assert_eq!(population(PopulationFacts { alleles: None, ..common(0.051, 0) })[0], None);
            assert_eq!(population(PopulationFacts { gene_ba1: Some(0.02), ..common(0.02, 2000) })[0], None);
            let listed = RuleSet::builtin().unwrap().read_population(&common(0.051, 2000), true).unwrap();
            assert_eq!(listed[0].reading, None);
            assert_eq!(
                population(PopulationFacts { gene_ba1: Some(0.01), ..common(0.02, 2000) })[0],
                Some(Strength::StandAlone)
            );
        }
        CalculationId::CredibleFrequencyDominant => {
            // The gene's share is not part of this formula, so a value outside 0 to 1 cannot stop it.
            let disease = DiseaseArchitecture { genetic_contribution: 0.0, ..DISEASE };
            for inheritance in [Inheritance::AutosomalDominant, Inheritance::Semidominant] {
                near(max_credible_frequency(inheritance, &disease), 0.01 * 0.5 * 0.5 / 0.25);
            }
            for inheritance in [Inheritance::XLinked, Inheritance::Mitochondrial, Inheritance::Unknown] {
                assert_eq!(max_credible_frequency(inheritance, &DISEASE), None);
            }
        }
        CalculationId::CredibleFrequencyRecessive => {
            // 0.1 (root of the prevalence) x 0.5 x 0.9 (root of the gene share) / 0.5 (root of the penetrance).
            near(max_credible_frequency(Inheritance::AutosomalRecessive, &DISEASE), 0.09);
            let no_share = DiseaseArchitecture { genetic_contribution: 0.0, ..DISEASE };
            assert_eq!(max_credible_frequency(Inheritance::AutosomalRecessive, &no_share), None);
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
            let with_ba1 = PopulationFacts { frequency: Some(0.06), alleles: Some(2000), ..filtering(0.01) };
            assert_eq!(population(with_ba1), [Some(Strength::StandAlone), None, None]);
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
            // A gene limit this high would allow PM2, but BA1 already applies.
            let with_ba1 = PopulationFacts { gene_pm2: Some(0.1), alleles: Some(2000), ..rare(0.06) };
            assert_eq!(population(with_ba1), [Some(Strength::StandAlone), None, None]);
            let contradictory = PopulationFacts { absent: true, alleles: Some(2000), ..rare(0.06) };
            assert_eq!(population(contradictory), [None; 3]);
            // The curator says absent, but the lookup saw copies in a group that does not count.
            let seen = PopulationFacts { absent: true, seen: true, ..rare(0.0) };
            assert_eq!(population(seen), [None; 3]);
            let zero = RuleSet::builtin().unwrap().read_population(&PopulationFacts { absent: false, ..seen }, false);
            assert!(zero.unwrap()[2].why.contains("not absent"));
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
            let (strongest, max) = (*revel.pathogenic.last().unwrap(), revel.max_score.unwrap());
            assert_eq!(rules.read_predictor("revel", max).unwrap().published, strongest.strength);
            assert_eq!(rules.read_predictor("revel", max + 0.1), None);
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
            // Moderate is missing from the list. The strength goes down to Supporting, never up to Strong.
            let mut gap = rules.clone();
            let ps3 = gap.criteria.iter_mut().find(|criterion| criterion.code == "PS3").unwrap();
            ps3.levels = vec![Strength::Supporting, Strength::Strong];
            assert_eq!(gap.reading("PS3", Strength::Moderate).unwrap().strength, Strength::Supporting);
        }
        _ => unreachable!("not a score or assay calculation"),
    }
}

fn patient_case(id: CalculationId) {
    let rules = RuleSet::builtin().unwrap();
    match id {
        CalculationId::Pp1Points => {
            assert_eq!(rules.pp1_points("recessive-unaffected", 7), Some(2.8), "more than the five in the table");
            assert_eq!(pp1_sharing_problem(1), None);
            assert!(pp1_sharing_problem(2).unwrap().contains("Table S1"));
        }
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
            let family_only = rules.read_locus(4.0, 0.0, false).unwrap();
            assert_eq!((family_only.sum, family_only.choices), (0.0, vec![]), "PP1 may not become PP4");
        }
        CalculationId::DeNovoTotal => {
            // Row 1 gives 2 x 2 points. Row 3 would give 2, but adds at most 1.
            let counts = [(2, 0), (0, 0), (4, 0), (0, 0)];
            let total = rules.read_de_novo(&counts, false).unwrap();
            assert_eq!((total.points, total.evidence.unwrap().strength), (5.0, Strength::VeryStrong));
            assert_eq!(rules.read_de_novo(&counts, true).unwrap().evidence.unwrap().strength, Strength::Strong);
            // Row 3 at half a point: Supporting, and nothing is left one step lower.
            let one = [(0, 0), (0, 0), (1, 0), (0, 0)];
            assert_eq!(rules.read_de_novo(&one, false).unwrap().evidence.unwrap().strength, Strength::Supporting);
            assert_eq!(rules.read_de_novo(&one, true).unwrap().evidence, None);
        }
        CalculationId::Pm3Total => {
            let table = rules.pm3.as_ref().unwrap();
            let limited = table.rows.iter().position(|row| row.max_points.is_some()).unwrap();
            let counts: Vec<u32> = (0..table.rows.len()).map(|i| if i == limited { 100 } else { 0 }).collect();
            assert_eq!(Some(rules.read_pm3(&counts).unwrap().points), table.rows[limited].max_points);
            for cut in &table.thresholds {
                // The first row gives one point for each patient.
                assert_eq!(table.rows[0].points, 1.0);
                let whole: Vec<u32> = (0..table.rows.len()).map(|i| if i == 0 { cut.at as u32 } else { 0 }).collect();
                if cut.at.fract() == 0.0 {
                    let reading = rules.read_pm3(&whole).unwrap().evidence.unwrap();
                    assert_eq!(reading.published, cut.strength, "at the threshold counts");
                }
            }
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
            assert_eq!(Strength::Supporting.lowered(1), None, "below Supporting PVS1 does not apply");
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
