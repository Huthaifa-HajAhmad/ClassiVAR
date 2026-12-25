//! gnomAD v4.1 (`gnomad_r4`) GraphQL lookup for one exact GRCh38 genomic substitution.
//! Reports exome/genome AC/AN/AF/homozygotes/FAF95, both together with a count for each group, and REVEL/SpliceAI/Pangolin predictors.
use crate::finding::score_from_text;
use crate::{Finding, Measure, PopulationCounts, SourceError, Tool};
use classivar_core::rules::GroupCount;
use classivar_core::variant::Substitution;
use serde::Deserialize;
use serde_json::json;

const ENDPOINT: &str = "https://gnomad.broadinstitute.org/api";
const MAX_BYTES: u64 = 512 * 1024;
const QUERY: &str = "query($v:String!){variant(variantId:$v,dataset:gnomad_r4){variant_id joint{ac an homozygote_count filters faf95{popmax popmax_population} populations{id ac an}} exome{ac an af homozygote_count filters faf95{popmax popmax_population}} genome{ac an af homozygote_count filters faf95{popmax popmax_population}} in_silico_predictors{id value flags}}}";

pub fn lookup(allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    let id = format!("{}-{}-{}-{}", allele.chromosome(), allele.position(), allele.reference(), allele.alternate());
    let body = json!({ "query": QUERY, "variables": { "v": id } }).to_string();
    let reply = crate::post_json(ENDPOINT, &body, "application/json", MAX_BYTES)?;
    read_reply(reply.status, &reply.body, allele)
}

#[derive(Deserialize)]
struct GraphQlReply {
    #[serde(default)]
    errors: Vec<GraphQlError>,
    data: Option<Data>,
}

#[derive(Deserialize)]
struct GraphQlError {
    message: String,
}

#[derive(Deserialize)]
struct Data {
    variant: Option<Variant>,
}

#[derive(Deserialize)]
struct Variant {
    variant_id: String,
    exome: Option<Subset>,
    genome: Option<Subset>,
    /// Exomes and genomes together.
    joint: Option<Subset>,
    #[serde(default)]
    in_silico_predictors: Vec<Predictor>,
}

#[derive(Deserialize)]
struct Subset {
    ac: u64,
    an: u64,
    af: Option<f64>,
    homozygote_count: Option<u64>,
    #[serde(default)]
    filters: Vec<String>,
    faf95: Option<Faf95>,
    #[serde(default)]
    populations: Vec<Group>,
}

#[derive(Deserialize)]
struct Group {
    id: String,
    ac: u64,
    an: u64,
}

#[derive(Deserialize)]
struct Faf95 {
    popmax: Option<f64>,
    popmax_population: Option<String>,
}

#[derive(Deserialize)]
struct Predictor {
    id: String,
    value: String,
}

fn read_reply(status: u16, body: &str, allele: Substitution) -> Result<Vec<Finding>, SourceError> {
    if status != 200 {
        return Err(SourceError::Status(status));
    }
    let reply: GraphQlReply = serde_json::from_str(body).map_err(|e| SourceError::Unexpected(e.to_string()))?;
    let expected =
        format!("{}-{}-{}-{}", allele.chromosome(), allele.position(), allele.reference(), allele.alternate());
    let data = reply.data.ok_or_else(|| SourceError::Unexpected("gnomAD reply omitted data".into()))?;
    let Some(variant) = data.variant else {
        if !reply.errors.is_empty() && reply.errors.iter().all(|e| e.message == "Variant not found") {
            let text = format!(
                "Absent from gnomAD v4.1 exomes and genomes ({expected}, 0 observed alleles). Verify site coverage before applying PM2."
            );
            return Ok(vec![Finding::new("gnomAD v4.1", text, Some(Measure::Absent))]);
        }
        if reply.errors.is_empty() {
            return Err(SourceError::Unexpected("gnomAD returned no variant record without Variant not found".into()));
        }
        let msg: String = reply.errors[0].message.chars().take(160).collect();
        return Err(SourceError::Unexpected(format!("gnomAD GraphQL error: {msg}")));
    };
    if !reply.errors.is_empty() {
        let msg: String = reply.errors[0].message.chars().take(160).collect();
        return Err(SourceError::Unexpected(format!("gnomAD GraphQL error: {msg}")));
    }
    if variant.variant_id != expected {
        return Err(SourceError::Unexpected("gnomAD returned a different variant ID".into()));
    }
    build_findings(variant)
}

fn check_unit_interval(value: Option<f64>) -> Result<Option<f64>, SourceError> {
    if let Some(v) = value
        && (!v.is_finite() || !(0.0..=1.0).contains(&v))
    {
        return Err(SourceError::Unexpected("gnomAD reported an impossible allele frequency".into()));
    }
    Ok(value)
}

fn format_subset(label: &str, s: Subset) -> Result<Finding, SourceError> {
    if s.ac > s.an {
        return Err(SourceError::Unexpected("gnomAD allele count exceeds allele number".into()));
    }
    let af = check_unit_interval(s.af)?;
    let popmax = check_unit_interval(s.faf95.as_ref().and_then(|f| f.popmax))?;
    let filter_note =
        if s.filters.is_empty() { String::new() } else { format!(" [QC filters: {}]", s.filters.join(", ")) };
    if s.an == 0 {
        let text = format!("0 called alleles (AN = 0){filter_note} · verify site coverage before applying PM2");
        return Ok(Finding::new(label, text, Some(Measure::NoCoverage)));
    }
    let af_text = af.map(|v| format!(" (AF {v:.3e})")).unwrap_or_default();
    let hom_text = s.homozygote_count.map(|h| format!(", {h} homozygotes")).unwrap_or_default();
    let faf_text = match (popmax, s.faf95.and_then(|f| f.popmax_population)) {
        (Some(v), Some(pop)) => format!(", FAF95 popmax {v:.3e} ({pop})"),
        (Some(v), None) => format!(", FAF95 popmax {v:.3e}"),
        (None, _) => String::new(),
    };
    let text = format!("{} of {} alleles{af_text}{hom_text}{faf_text}{filter_note}", s.ac, s.an);
    // gnomAD may leave the frequency out. The two counts still give it.
    let value = af.unwrap_or(s.ac as f64 / s.an as f64);
    Ok(Finding::new(label, text, Some(Measure::Frequency { value })))
}

/// The whole dataset with a count for each genetic ancestry group. gnomAD also splits each
/// group by sex (`afr_XX`, `XX`) and repeats the total with an empty id; those are left out.
fn joint_finding(joint: Subset) -> Result<Finding, SourceError> {
    let whole_group = |group: &&Group| !group.id.contains('_') && !matches!(group.id.as_str(), "" | "XX" | "XY");
    let groups: Vec<_> = joint
        .populations
        .iter()
        .filter(whole_group)
        .map(|group| GroupCount { id: group.id.clone(), observed: group.ac, tested: group.an })
        .collect();
    if groups.iter().any(|group| group.observed > group.tested) {
        return Err(SourceError::Unexpected("gnomAD allele count exceeds allele number in a group".into()));
    }
    let mut ids = std::collections::HashSet::new();
    if !groups.iter().all(|group| ids.insert(group.id.as_str())) {
        return Err(SourceError::Unexpected("gnomAD listed one group twice".into()));
    }
    let counts = PopulationCounts {
        groups,
        filtering_frequency: joint.faf95.as_ref().and_then(|faf| faf.popmax),
        filtering_group: joint.faf95.as_ref().and_then(|faf| faf.popmax_population.clone()),
        quality_warnings: joint.filters.clone(),
    };
    let has_data = joint.an > 0 && !counts.groups.is_empty();
    let mut finding = format_subset("gnomAD v4.1 exomes and genomes together", joint)?;
    finding.population = has_data.then_some(counts);
    Ok(finding)
}

fn build_findings(variant: Variant) -> Result<Vec<Finding>, SourceError> {
    let mut out = Vec::new();
    if let Some(ex) = variant.exome {
        out.push(format_subset("gnomAD v4.1 exomes", ex)?);
    }
    if let Some(ge) = variant.genome {
        out.push(format_subset("gnomAD v4.1 genomes", ge)?);
    }
    if let Some(joint) = variant.joint {
        out.push(joint_finding(joint)?);
    }
    for pred in variant.in_silico_predictors {
        let (source, tool, range) = match pred.id.as_str() {
            "revel_max" => ("REVEL (gnomAD v4.1)", Tool::Revel, 0.0..=1.0),
            "spliceai_ds_max" => ("SpliceAI (gnomAD v4.1)", Tool::SpliceAi, 0.0..=1.0),
            // Pangolin is negative when the variant weakens a splice site.
            "pangolin_largest_ds" => ("Pangolin (gnomAD v4.1)", Tool::Pangolin, -1.0..=1.0),
            _ => continue,
        };
        let value = score_from_text(&pred.value, range)
            .ok_or_else(|| SourceError::Unexpected(format!("{source}: '{}' is not a possible score", pred.value)))?;
        let text = format!("Computational prediction · score {}", pred.value);
        out.push(Finding::new(source, text, Some(Measure::Score { tool, value })));
    }
    if out.is_empty() {
        let text = "Listed in gnomAD v4.1 with no exome or genome allele counts (AN = 0). Verify site coverage before applying PM2.";
        out.push(Finding::new("gnomAD v4.1", text, Some(Measure::NoCoverage)));
    }
    Ok(out)
}

#[cfg(test)]
mod tests;
