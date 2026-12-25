use super::*;
use axum::body::{Body, to_bytes};
use axum::http::Request;
use classivar_core::rules::GroupCount;
use classivar_sources::{GroupHemizygotes, HemizygoteCounts, Measure, PopulationCounts, Tool, clingen, g2p, panelapp};
use serde_json::{Value, json};
use tower::ServiceExt;

#[tokio::test]
async fn rejects_invalid_queries_before_contacting_sources() {
    for (provider, body) in [
        ("registry", json!({"query":"17-43057062-T-TG"})),
        ("registry", json!({"query":"CA024770","build":"unknown"})),
        ("clinvar", json!({"query":"0"})),
        ("clingen", json!({"query":"RYR1","records":[]})),
        ("g2p", json!({"query":"not a gene"})),
        ("protvar", json!({"query":"NC_000017.10:g.41209082dup"})),
        ("protvar", json!({"query":"NC_000017.11:g.43057065dup"})),
        ("protvar", json!({"query":"NC_000019.10:g.38500636c>t"})),
        ("protvar", json!({"query":"NC_012920.1:g.10A>G"})),
        ("protvar", json!({"query":"NC_000019.9:g.38991276C>T"})),
        ("gnomad", json!({"query":"CA024770"})),
        ("gnomad", json!({"query":"NC_000019.10:g.38500636c>t"})),
        ("gnomad", json!({"query":"NC_012920.1:g.10A>G"})),
        ("gnomad", json!({"query":"NC_000019.9:g.38991276C>T"})),
        ("gnomad", json!({"query":"NC_000017.10:g.41209082dup"})),
        ("gnomad", json!({"query":"NC_000001.11:g.100_101delinsTT"})),
        ("vep", json!({"query":"NC_000001.11:g.101_150del"})),
        ("vep", json!({"query":"CA024770"})),
        ("other", json!({"query":"RYR1"})),
    ] {
        let request = Request::post(format!("/api/v1/{provider}"))
            .header("content-type", "application/json")
            .body(Body::from(body.to_string()))
            .unwrap();
        let response = app().oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{provider}");
        let bytes = to_bytes(response.into_body(), 4096).await.unwrap();
        let error: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(error["ok"], false);
        assert!(error["message"].as_str().is_some_and(|m| !m.is_empty()));
        assert!(error.get("data").is_none());
    }
}

#[test]
fn a_timeout_differs_from_a_successful_empty_lookup() {
    let (status, Json(error)) = reply(Err(Failure::Source(SourceError::Timeout)));
    let error = sent(&error);
    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(error["ok"], false);
    assert!(error.get("data").is_none());
    let (_, Json(found)) = reply(Ok(Fetched { source: "ClinVar", fetched_on: "2026-11-21".into(), value: vec![] }));
    assert_eq!(sent(&found), json!({"ok":true,"source":"ClinVar","fetched_on":"2026-11-21","data":[]}));
}

/// The item as the browser receives it.
fn sent(value: &impl Serialize) -> Value {
    serde_json::to_value(value).unwrap()
}

#[test]
fn reports_keep_the_labs_date_and_citations_separate_from_counted_evidence() {
    let xml = include_str!("../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    let variation = clinvar::parse_variation(xml).unwrap().unwrap();
    let submission = variation.submissions.iter().find(|s| s.last_evaluated.is_some() && !s.pubmed_ids.is_empty());
    let submission = submission.unwrap();
    let detail = submission_detail(submission);
    assert!(detail.contains(submission.last_evaluated.as_deref().unwrap()));
    assert!(detail.contains(&submission.pubmed_ids[0]));
}

#[test]
fn clinvar_variation_items_preserve_envelope_and_expose_structured_submissions() {
    let xml = include_str!("../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    let variation = clinvar::parse_variation(xml).unwrap().unwrap();
    let items: Vec<Value> = variation_reports(variation, 17677).iter().map(sent).collect();
    assert_eq!(items.len(), 4);

    for item in &items {
        assert!(item["title"].as_str().is_some_and(|s| !s.is_empty()));
        assert!(item["detail"].as_str().is_some_and(|s| !s.is_empty()));
        assert!(item.get("criteria").is_none());
        let sub = &item["submission"];
        assert!(sub.is_object(), "expected structured submission payload");
        assert!(sub.get("criteria").is_none());
        assert_eq!(sub["variation_accession"], "VCV000017677");
        assert_eq!(sub["source_url"], "https://www.ncbi.nlm.nih.gov/clinvar/variation/17677/");
    }

    let lmm = items.iter().find(|i| i["submission"]["accession"] == "SCV000271320").unwrap();
    assert_eq!(lmm["submission"]["class"], "pathogenic");
    assert_eq!(lmm["submission"]["classification"], "Pathogenic");
    assert_eq!(lmm["submission"]["last_evaluated"], "2022-11-23");
    assert_eq!(lmm["submission"]["stated_criteria"], "PS4, PVS1");
    assert_eq!(lmm["submission"]["pubmed_ids"], json!(["22185575", "9042909"]));
    assert_eq!(lmm["submission"]["condition"]["name"], "Hereditary breast ovarian cancer syndrome");
    assert_eq!(lmm["submission"]["condition"]["inheritance"], "unknown");
    assert!(lmm["submission"]["narrative"].as_str().unwrap().contains("Ashkenazi Jewish"));

    let igm = items.iter().find(|i| i["submission"]["accession"] == "SCV007449512").unwrap();
    assert_eq!(igm["submission"]["condition"]["mondo"], "MONDO:0015356");
    assert_eq!(igm["submission"]["pubmed_ids"].as_array().unwrap().len(), 7);

    let gene_reviews = items.iter().find(|i| i["submission"]["accession"] == "SCV000086949").unwrap();
    assert_eq!(gene_reviews["submission"]["classification"], "not provided");
    assert!(gene_reviews["submission"]["class"].is_null(), "unclassified stays null");
    assert!(gene_reviews["submission"]["last_evaluated"].is_null(), "missing date stays null");
}

#[tokio::test]
async fn lookup_responses_send_no_store_cache_control() {
    let request = Request::post("/api/v1/clinvar")
        .header("content-type", "application/json")
        .body(Body::from(json!({"query":"0"}).to_string()))
        .unwrap();
    let response = app().oneshot(request).await.unwrap();
    assert_eq!(response.headers().get("cache-control").and_then(|v| v.to_str().ok()), Some("no-store"));
}

fn curation(disease: &str, disease_id: &str, inheritance: &str, classification: &str) -> clingen::Curation {
    clingen::Curation {
        disease: disease.into(),
        disease_id: disease_id.into(),
        inheritance: inheritance.into(),
        classification: classification.into(),
        report_url: String::new(),
        classified_on: "2024-01-01".into(),
        expert_panel: "Congenital Myopathies".into(),
    }
}

#[test]
fn a_clingen_rating_is_sent_in_words_and_as_values() {
    let rated = sent(&genes::clingen_row(curation("RYR1-related myopathy", "MONDO:0100150", "AR", "Definitive")));
    assert_eq!(rated["detail"], "Definitive · AR · MONDO:0100150 · Congenital Myopathies · 2024-01-01");
    assert_eq!(
        rated["gene_link"],
        json!({
            "disease_id": "MONDO:0100150",
            "inheritance": "autosomal_recessive",
            "rating": "Definitive",
            "support": "high",
            "suggested_decision": "established",
        })
    );
    let unmapped = sent(&genes::clingen_row(curation("Unmapped disorder", "", "AD", "Limited")));
    assert!(unmapped["gene_link"]["disease_id"].is_null());
    assert_eq!(unmapped["gene_link"]["suggested_decision"], "not_established");
    let other_id = sent(&genes::clingen_row(curation("Unmapped disorder", "OMIM:145600", "AD", "Limited")));
    assert!(other_id["gene_link"]["disease_id"].is_null(), "only a MONDO id can become the case's condition id");
    assert!(!unmapped["detail"].as_str().unwrap().contains("·  ·"));
}

#[test]
fn g2p_and_panelapp_rows_suggest_an_inheritance_but_never_a_gene_answer() {
    let record: g2p::G2pRecord = serde_json::from_value(json!({
        "disease": "BRCA1-related cancer", "genotype": "monoallelic_autosomal", "confidence": "definitive",
    }))
    .unwrap();
    let row = sent(&genes::g2p_row(record));
    assert_eq!(row["gene_link"]["inheritance"], "autosomal_dominant");
    assert_eq!(row["gene_link"]["support"], "high");
    assert!(row["gene_link"]["suggested_decision"].is_null());

    let row = sent(&genes::panel_row(panelapp::PanelEntry {
        panel_id: 1,
        panel_name: "Congenital myopathy".into(),
        panel_version: "4.0".into(),
        confidence: panelapp::Confidence::Amber,
        mode_of_inheritance: "BOTH monoallelic and biallelic, autosomal or pseudoautosomal".into(),
        phenotypes: Vec::new(),
    }));
    assert_eq!(row["gene_link"]["inheritance"], "unknown", "both modes is not one inheritance");
    assert_eq!(row["gene_link"]["rating"], "amber (some)");
    assert!(row["gene_link"]["suggested_decision"].is_null());
}

#[test]
fn annotations_carry_their_number_and_their_counts() {
    let finding = |measure| Finding {
        source: "Ensembl VEP".into(),
        text: "text".into(),
        pmids: vec![],
        measure,
        population: None,
    };
    let item = sent(&annotation(finding(Some(Measure::Score { tool: Tool::Revel, value: 0.828 }))));
    assert_eq!(item["measure"], json!({"kind": "score", "tool": "revel", "value": 0.828}));
    assert!(item.get("population").is_none());
    let counts = PopulationCounts {
        groups: vec![GroupCount { id: "afr".into(), observed: 1, tested: 75_032 }],
        filtering_frequency: None,
        filtering_group: None,
        quality_warnings: vec![],
        hemizygotes: Some(HemizygoteCounts {
            total: Some(1),
            groups: vec![GroupHemizygotes { id: "afr".into(), count: 1 }],
        }),
    };
    let item = sent(&annotation(Finding { population: Some(counts), ..finding(None) }));
    assert_eq!(item["population"]["groups"], json!([{"id": "afr", "observed": 1, "tested": 75_032}]));
    assert_eq!(item["population"]["hemizygotes"], json!({"total": 1, "groups": [{"id": "afr", "count": 1}]}));
}
