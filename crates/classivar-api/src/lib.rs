//! Only the requested public identifier goes to a source. Cases stay in the browser.

// A panic would lose the curator's work, so errors are returned. Tests may still unwrap.
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

use axum::extract::{DefaultBodyLimit, Path, rejection::JsonRejection};
use axum::http::{HeaderName, StatusCode, header::CACHE_CONTROL};
use axum::{Json, Router, routing::post};
use classivar_core::variant::{self, Build, Substitution};
use classivar_sources::{Fetched, Finding, Measure, SourceError, Tool, allele_registry, clinvar, gnomad, protvar, vep};
use serde::{Deserialize, Serialize};
use tokio::sync::Semaphore;

pub mod answer;
mod genes;
#[cfg(test)]
mod tests;

use answer::{LookupFailed, LookupFound, LookupItem, Submission};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Query {
    query: String,
    build: Option<Build>,
}

enum Failure {
    Invalid(String),
    Source(SourceError),
    Busy,
    Internal,
}

impl From<SourceError> for Failure {
    fn from(error: SourceError) -> Self {
        Self::Source(error)
    }
}

type Results = Result<Fetched<Vec<LookupItem>>, Failure>;

#[derive(Serialize)]
#[serde(untagged)]
enum Answer {
    Found(LookupFound),
    Failed(LookupFailed),
}

pub fn app() -> Router {
    Router::new().route("/api/v1/{provider}", post(search)).layer(DefaultBodyLimit::max(4096))
}

async fn search(
    Path(provider): Path<String>,
    input: Result<Json<Query>, JsonRejection>,
) -> (StatusCode, [(HeaderName, &'static str); 1], Json<Answer>) {
    static SLOTS: Semaphore = Semaphore::const_new(8);
    let no_store = [(CACHE_CONTROL, "no-store")];
    let Ok(Json(input)) = input else {
        let (status, body) = reply(Err(Failure::Invalid("Send only a query and an optional genome build.".into())));
        return (status, no_store, body);
    };
    let Ok(slot) = SLOTS.try_acquire() else {
        let (status, body) = reply(Err(Failure::Busy));
        return (status, no_store, body);
    };
    let result = tokio::task::spawn_blocking(move || {
        let _slot = slot;
        lookup(&provider, input.query.trim(), input.build)
    })
    .await;
    let (status, body) = reply(result.unwrap_or(Err(Failure::Internal)));
    (status, no_store, body)
}

fn reply(result: Results) -> (StatusCode, Json<Answer>) {
    let (status, message) = match result {
        Ok(found) => {
            let Fetched { source, fetched_on, value: data } = found;
            let body = LookupFound { ok: true, source: source.into(), fetched_on, data };
            return (StatusCode::OK, Json(Answer::Found(body)));
        }
        Err(Failure::Invalid(reason)) => (StatusCode::BAD_REQUEST, reason),
        Err(Failure::Source(SourceError::InvalidSymbol(_))) => (StatusCode::BAD_REQUEST, "Enter a gene symbol.".into()),
        Err(Failure::Source(error)) => (StatusCode::BAD_GATEWAY, error.to_string()),
        Err(Failure::Busy) => (StatusCode::SERVICE_UNAVAILABLE, "The lookup service is busy. Try again later.".into()),
        Err(Failure::Internal) => (StatusCode::INTERNAL_SERVER_ERROR, "The lookup could not finish.".into()),
    };
    (status, Json(Answer::Failed(LookupFailed { ok: false, message })))
}

fn lookup(provider: &str, query: &str, build: Option<Build>) -> Results {
    match provider {
        "registry" => registry(query, build),
        "clinvar" => reports(query),
        "vep" | "protvar" | "gnomad" => annotations(provider, query),
        _ => genes::search(provider, query),
    }
}

fn rows<T>(response: Fetched<T>, convert: impl FnOnce(T) -> Vec<LookupItem>) -> Fetched<Vec<LookupItem>> {
    Fetched { source: response.source, fetched_on: response.fetched_on, value: convert(response.value) }
}

fn registry(query: &str, build: Option<Build>) -> Results {
    let variant = variant::parse(query).map_err(|e| Failure::Invalid(e.message()))?;
    let request = variant.query(build).map_err(|e| Failure::Invalid(e.message().into()))?;
    Ok(rows(allele_registry::lookup(&request)?, |result| match result {
        allele_registry::Lookup::NotFound => vec![],
        allele_registry::Lookup::Found(alleles) => alleles
            .into_iter()
            .map(|allele| LookupItem {
                title: allele.allele_id.as_deref().unwrap_or("Registry allele").into(),
                detail: allele.display_name().unwrap_or(query).into(),
                identity: Some(allele),
                ..LookupItem::default()
            })
            .collect(),
    }))
}

fn reports(query: &str) -> Results {
    let id = query
        .parse::<u64>()
        .ok()
        .filter(|id| *id > 0)
        .ok_or_else(|| Failure::Invalid("Enter a numeric ClinVar variation ID.".into()))?;
    Ok(rows(clinvar::lookup_variation(id)?, |result| {
        result.into_iter().flat_map(|record| variation_reports(record, id)).collect()
    }))
}

fn variation_reports(variation: clinvar::ClinVarVariation, variation_id: u64) -> Vec<LookupItem> {
    let clinvar::ClinVarVariation { accession, name, submissions } = variation;
    let source_url = format!("https://www.ncbi.nlm.nih.gov/clinvar/variation/{variation_id}/");
    submissions
        .into_iter()
        .map(|sub| LookupItem {
            title: format!("{} ({})", sub.submitter, sub.accession),
            detail: submission_detail(&sub),
            submission: Some(Submission {
                accession: sub.accession,
                submitter: sub.submitter,
                last_evaluated: sub.last_evaluated,
                classification: sub.classification,
                class: sub.class,
                review_status: sub.review_status,
                condition: sub.condition,
                stated_criteria: sub.stated_criteria,
                narrative: sub.narrative,
                pubmed_ids: sub.pubmed_ids,
                variation_accession: accession.clone(),
                variation_name: name.clone(),
                source_url: source_url.clone(),
            }),
            ..LookupItem::default()
        })
        .collect()
}

fn submission_detail(submission: &clinvar::ClinVarSubmission) -> String {
    let mut details = vec![submission.classification.clone(), submission.review_status.clone()];
    if let Some(condition) = &submission.condition {
        details.push(condition.name.clone());
    }
    if let Some(date) = &submission.last_evaluated {
        details.push(format!("Evaluated {date}"));
    }
    if !submission.pubmed_ids.is_empty() {
        details.push(format!("PubMed {}", submission.pubmed_ids.join(", ")));
    }
    details.push(submission.narrative.clone());
    details.retain(|text| !text.is_empty());
    details.join(" · ")
}

fn annotations(provider: &str, query: &str) -> Results {
    let allele = Substitution::from_grch38(query)
        .ok_or_else(|| Failure::Invalid("Use a single substitution on a GRCh38 chromosome accession.".into()))?;
    let (source, findings) = match provider {
        "protvar" => ("EMBL-EBI ProtVar", protvar::lookup(allele)?),
        "gnomad" => ("gnomAD v4.1", gnomad::lookup(allele)?),
        _ => ("Ensembl VEP", vep::lookup(allele)?.into_iter().filter(shown_from_vep).collect()),
    };
    let value = findings.into_iter().map(annotation).collect();
    Ok(Fetched { source, fetched_on: classivar_sources::utc_today(), value })
}

/// The browser takes frequencies from gnomAD itself, and shows no SIFT or PolyPhen-2.
fn shown_from_vep(finding: &Finding) -> bool {
    matches!(finding.measure, Some(Measure::Score { tool: Tool::Revel | Tool::SpliceAi, .. } | Measure::Citations))
}

fn annotation(finding: Finding) -> LookupItem {
    LookupItem {
        title: finding.source,
        detail: finding.text,
        measure: finding.measure,
        population: finding.population,
        pmids: Some(finding.pmids),
        ..LookupItem::default()
    }
}
