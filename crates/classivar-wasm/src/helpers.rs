//! Pure Rust wrappers over `classivar-core`'s seven evidence helper readers.

use classivar_core::Inheritance;
use classivar_core::rules::{
    AssayValidation, DiseaseArchitecture, GroupCount, PopulationFacts, max_credible_frequency, pp1_sharing_problem,
};
use serde::Deserialize;

use crate::engine::with_active_rules;
use crate::review_dto::*;
use crate::rules_bundle::reading_dto;

fn to_json<T: serde::Serialize>(value: &T) -> Result<String, String> {
    serde_json::to_string(value).map_err(|error| error.to_string())
}

#[derive(Debug, Deserialize)]
struct DiseaseArchitectureInput {
    prevalence: f64,
    penetrance: f64,
    allelic_contribution: f64,
    genetic_contribution: f64,
}

#[derive(Debug, Deserialize)]
struct PopulationInput {
    frequency: Option<f64>,
    alleles: Option<u64>,
    filtering_frequency: Option<f64>,
    #[serde(default)]
    absent: bool,
    #[serde(default)]
    seen: bool,
    inheritance: Option<Inheritance>,
    architecture: Option<DiseaseArchitectureInput>,
    gene_ba1: Option<f64>,
    gene_bs1: Option<f64>,
    gene_pm2: Option<f64>,
}

/// Read population frequency facts against the active rules (BA1, BS1, PM2).
pub fn read_population(input_json: &str, on_ba1_exception_list: bool) -> Result<String, String> {
    let input: PopulationInput = serde_json::from_str(input_json).map_err(|e| e.to_string())?;
    let architecture = input.architecture.map(|a| DiseaseArchitecture {
        prevalence: a.prevalence,
        penetrance: a.penetrance,
        allelic_contribution: a.allelic_contribution,
        genetic_contribution: a.genetic_contribution,
    });
    let facts = PopulationFacts {
        frequency: input.frequency,
        alleles: input.alleles,
        filtering_frequency: input.filtering_frequency,
        absent: input.absent,
        seen: input.seen,
        inheritance: input.inheritance,
        architecture,
        gene_ba1: input.gene_ba1,
        gene_bs1: input.gene_bs1,
        gene_pm2: input.gene_pm2,
    };
    let max_credible = input.inheritance.zip(architecture).and_then(|(inh, arch)| max_credible_frequency(inh, &arch));
    with_active_rules(|rules, _| {
        let findings = rules
            .read_population(&facts, on_ba1_exception_list)
            .ok_or_else(|| "The active rules have no population frequency table.".to_string())?
            .into_iter()
            .map(|f| PopulationFindingDto {
                code: f.code.to_string(),
                reading: f.reading.as_ref().map(reading_dto),
                why: f.why,
            })
            .collect();
        to_json(&PopulationResultDto { max_credible_frequency: max_credible, findings })
    })
}

/// The highest continental frequency among the counts of a lookup, for the population worksheet.
pub fn read_population_groups(groups_json: &str) -> Result<String, String> {
    let groups: Vec<GroupCount> = serde_json::from_str(groups_json).map_err(|e| e.to_string())?;
    with_active_rules(|rules, _| to_json(&rules.continental_frequency(&groups)))
}

/// Read one predictor tool score against the active rules (PP3/BP4).
pub fn read_predictor(predictor_id: &str, score: f64) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let reading = rules.read_predictor(predictor_id, score).as_ref().map(reading_dto);
        to_json(&reading)
    })
}

/// Read functional assay control counts against the active rules (PS3/BS3).
pub fn read_functional_controls(
    damaging: bool,
    experimental_controls: bool,
    pathogenic_controls: u32,
    benign_controls: u32,
) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let assay = AssayValidation { experimental_controls, pathogenic_controls, benign_controls };
        let reading = rules.read_functional_controls(damaging, assay).as_ref().map(reading_dto);
        to_json(&reading)
    })
}

/// Read an OddsPath value against the active rules (PS3/BS3).
pub fn read_oddspath(value: f64) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let reading = rules.read_oddspath(value).as_ref().map(reading_dto);
        to_json(&reading)
    })
}

#[derive(Debug, Deserialize)]
struct SegregationCountInput {
    kind_id: String,
    count: u32,
}

#[derive(Debug, Deserialize)]
struct LocusInput {
    diagnostic_yield: Option<f64>,
    #[serde(default = "one")]
    variants_on_allele: u32,
    #[serde(default)]
    segregation_counts: Vec<SegregationCountInput>,
    /// The curator said that more than one gene can cause the phenotype. Never assumed.
    #[serde(default)]
    pp1_allowed: bool,
}

fn one() -> u32 {
    1
}

/// Read PP1 co-segregation and PP4 phenotype specificity points against the active rules.
pub fn read_locus(input_json: &str) -> Result<String, String> {
    let input: LocusInput = serde_json::from_str(input_json).map_err(|e| e.to_string())?;
    with_active_rules(|rules, _| {
        let table = rules
            .locus_evidence
            .as_ref()
            .ok_or_else(|| "The active rules have no locus evidence table.".to_string())?;
        let pp4_points =
            input.diagnostic_yield.and_then(|y| rules.pp4_points(y, input.variants_on_allele)).unwrap_or(0.0);
        let below_text_minimum = input
            .diagnostic_yield
            .is_some_and(|y| y > 0.0 && y / f64::from(input.variants_on_allele.max(1)) < table.yield_text_minimum);
        let family = if input.pp1_allowed { input.segregation_counts.as_slice() } else { &[] };
        if family.iter().any(|entry| entry.count > 0)
            && let Some(problem) = pp1_sharing_problem(input.variants_on_allele)
        {
            return Err(problem.to_string());
        }
        let pp1_points: f64 = family.iter().filter_map(|entry| rules.pp1_points(&entry.kind_id, entry.count)).sum();
        let reading = rules
            .read_locus(pp1_points, pp4_points, input.pp1_allowed)
            .ok_or_else(|| "Invalid PP1/PP4 point values.".to_string())?;
        let choices = reading
            .choices
            .into_iter()
            .map(|c| LocusChoiceDto {
                pp1: c.pp1.and_then(|s| rules.reading("PP1", s)).as_ref().map(reading_dto),
                pp4: c.pp4.and_then(|s| rules.reading("PP4", s)).as_ref().map(reading_dto),
            })
            .collect();
        to_json(&LocusReadingDto {
            pp1_points,
            pp4_points,
            sum: reading.sum,
            total: reading.total,
            capped: reading.capped,
            below_text_minimum,
            choices,
        })
    })
}

/// Read a BS4 non-segregation situation against the active rules.
pub fn read_non_segregation(situation_id: &str) -> Result<String, String> {
    with_active_rules(|rules, _| {
        let table = rules
            .non_segregation
            .as_ref()
            .ok_or_else(|| "The active rules have no non-segregation table.".to_string())?;
        let situation = table
            .situations
            .iter()
            .find(|s| s.id == situation_id)
            .ok_or_else(|| format!("Unknown non-segregation situation '{situation_id}'."))?;
        let reading = rules.read_non_segregation(situation_id).as_ref().map(reading_dto);
        to_json(&NonSegregationReadingDto {
            situation_id: situation.id.clone(),
            applies: situation.applies,
            text: situation.text.clone(),
            reading,
        })
    })
}

#[derive(Debug, Deserialize)]
struct DeNovoInput {
    counts: Vec<[u32; 2]>,
    #[serde(default)]
    recessive_without_second_variant: bool,
}

/// Read de novo patient counts against the active rules (PS2 / PM6).
pub fn read_de_novo(input_json: &str) -> Result<String, String> {
    let input: DeNovoInput = serde_json::from_str(input_json).map_err(|e| e.to_string())?;
    let pairs: Vec<(u32, u32)> = input.counts.into_iter().map(|[c, u]| (c, u)).collect();
    with_active_rules(|rules, _| {
        let reading = rules
            .read_de_novo(&pairs, input.recessive_without_second_variant)
            .ok_or_else(|| "De novo counts do not match the active rule table.".to_string())?;
        to_json(&DeNovoReadingDto {
            points: reading.points,
            evidence: reading.evidence.as_ref().map(reading_dto),
            pm6: reading.pm6.as_ref().map(reading_dto),
            lowered_for_recessive: reading.lowered_for_recessive,
        })
    })
}

/// Read PM3 recessive patient counts against the active rules.
pub fn read_pm3(counts_json: &str) -> Result<String, String> {
    let counts: Vec<u32> = serde_json::from_str(counts_json).map_err(|e| e.to_string())?;
    with_active_rules(|rules, _| {
        let reading =
            rules.read_pm3(&counts).ok_or_else(|| "PM3 counts do not match the active rule table.".to_string())?;
        to_json(&Pm3ReadingDto { points: reading.points, evidence: reading.evidence.as_ref().map(reading_dto) })
    })
}
