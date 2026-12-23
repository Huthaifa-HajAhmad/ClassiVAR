//! Only the requested public identifier goes to a source. Cases stay in the browser.

#![forbid(unsafe_code)]
// A panic would lose the curator's work, so errors are returned. Tests may still unwrap.
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

use axum::extract::{DefaultBodyLimit, Path, rejection::JsonRejection};
use axum::http::{HeaderName, StatusCode, header::CACHE_CONTROL};
use axum::{Json, Router, routing::post};
use classivar_core::variant::{self, Build, Substitution};
use classivar_sources::{Fetched, SourceError, allele_registry, clinvar, gnomad, myvariant, protvar, vep};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::Semaphore;

mod genes;
#[cfg(test)]
mod tests;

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

type Results = Result<Fetched<Vec<Value>>, Failure>;

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8787").await?;
    axum::serve(listener, app()).await
}

fn app() -> Router {
    Router::new().route("/api/v1/{provider}", post(search)).layer(DefaultBodyLimit::max(4096))
}

async fn search(
    Path(provider): Path<String>,
    input: Result<Json<Query>, JsonRejection>,
) -> (StatusCode, [(HeaderName, &'static str); 1], Json<Value>) {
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

fn reply(result: Results) -> (StatusCode, Json<Value>) {
    let (status, message) = match result {
        Ok(found) => {
            let body = json!({"ok":true, "source":found.source, "fetched_on":found.fetched_on, "data":found.value});
            return (StatusCode::OK, Json(body));
        }
        Err(Failure::Invalid(reason)) => (StatusCode::BAD_REQUEST, reason),
        Err(Failure::Source(SourceError::InvalidSymbol(_))) => (StatusCode::BAD_REQUEST, "Enter a gene symbol.".into()),
        Err(Failure::Source(error)) => (StatusCode::BAD_GATEWAY, error.to_string()),
        Err(Failure::Busy) => (StatusCode::SERVICE_UNAVAILABLE, "The lookup service is busy. Try again later.".into()),
        Err(Failure::Internal) => (StatusCode::INTERNAL_SERVER_ERROR, "The lookup could not finish.".into()),
    };
    (status, Json(json!({"ok":false, "message":message})))
}

fn lookup(provider: &str, query: &str, build: Option<Build>) -> Results {
    match provider {
        "registry" => registry(query, build),
        "clinvar" => reports(query),
        "vep" | "myvariant" | "protvar" | "gnomad" => annotations(provider, query),
        _ => genes::search(provider, query),
    }
}

fn rows<T>(response: Fetched<T>, convert: impl FnOnce(T) -> Vec<Value>) -> Fetched<Vec<Value>> {
    Fetched { source: response.source, fetched_on: response.fetched_on, value: convert(response.value) }
}

fn registry(query: &str, build: Option<Build>) -> Results {
    let variant = variant::parse(query).map_err(|e| Failure::Invalid(e.message()))?;
    let request = variant.query(build).map_err(|e| Failure::Invalid(e.message().into()))?;
    Ok(rows(allele_registry::lookup(&request)?, |result| match result {
        allele_registry::Lookup::NotFound => vec![],
        allele_registry::Lookup::Found(alleles) => alleles
            .into_iter()
            .map(|allele| {
                json!({
                    "title":allele.allele_id.as_deref().unwrap_or("Registry allele"),
                    "detail":allele.display_name().unwrap_or(query),
                    "identity":allele
                })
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

fn variation_reports(variation: clinvar::ClinVarVariation, variation_id: u64) -> Vec<Value> {
    let source_url = format!("https://www.ncbi.nlm.nih.gov/clinvar/variation/{variation_id}/");
    variation
        .submissions
        .into_iter()
        .map(|sub| report_with_variation(sub, Some(&variation.accession), Some(&variation.name), Some(&source_url)))
        .collect()
}

#[cfg(test)]
fn report(submission: clinvar::ClinVarSubmission) -> Value {
    report_with_variation(submission, None, None, None)
}

fn report_with_variation(
    submission: clinvar::ClinVarSubmission,
    variation_accession: Option<&str>,
    variation_name: Option<&str>,
    source_url: Option<&str>,
) -> Value {
    let title = format!("{} ({})", submission.submitter, submission.accession);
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
    json!({
        "title": title,
        "detail": details.join(" · "),
        "submission": {
            "accession": submission.accession,
            "submitter": submission.submitter,
            "last_evaluated": submission.last_evaluated,
            "classification": submission.classification,
            "class": submission.class,
            "review_status": submission.review_status,
            "condition": submission.condition,
            "stated_criteria": submission.stated_criteria,
            "narrative": submission.narrative,
            "pubmed_ids": submission.pubmed_ids,
            "variation_accession": variation_accession,
            "variation_name": variation_name,
            "source_url": source_url,
        }
    })
}

fn annotations(provider: &str, query: &str) -> Results {
    let allele = Substitution::from_grch38(query)
        .ok_or_else(|| Failure::Invalid("Use a single substitution on a GRCh38 chromosome accession.".into()))?;
    let (source, mut findings) = match provider {
        "myvariant" => ("MyVariant.info", myvariant::lookup(allele)?),
        "protvar" => ("EMBL-EBI ProtVar", protvar::lookup(allele)?),
        "gnomad" => ("gnomAD v4.1", gnomad::lookup(allele)?),
        _ => ("Ensembl VEP", vep::lookup(allele)?),
    };
    if provider == "vep" {
        findings.retain(|f| {
            f.source.starts_with("REVEL") || f.source.starts_with("SpliceAI") || f.source.starts_with("PubMed")
        });
    }
    let value = findings.into_iter().map(|f| json!({"title":f.source,"detail":f.text,"pmids":f.pmids})).collect();
    Ok(Fetched { source, fetched_on: classivar_sources::utc_today(), value })
}
