use super::*;
use axum::body::{Body, to_bytes};
use axum::http::Request;
use tower::ServiceExt;

#[tokio::test]
async fn rejects_invalid_queries_before_contacting_sources() {
    for (provider, body) in [
        ("registry", json!({"query":"17-43057062-T-TG"})),
        ("registry", json!({"query":"CA024770","build":"unknown"})),
        ("clinvar", json!({"query":"0"})),
        ("clingen", json!({"query":"RYR1","records":[]})),
        ("g2p", json!({"query":"not a gene"})),
        ("myvariant", json!({"query":"NC_000017.10:g.41209082dup"})),
        ("protvar", json!({"query":"NC_000017.10:g.41209082dup"})),
        ("protvar", json!({"query":"NC_000019.10:g.38500636c>t"})),
        ("protvar", json!({"query":"NC_012920.1:g.10A>G"})),
        ("protvar", json!({"query":"NC_000019.9:g.38991276C>T"})),
        ("gnomad", json!({"query":"CA024770"})),
        ("gnomad", json!({"query":"NC_000019.10:g.38500636c>t"})),
        ("gnomad", json!({"query":"NC_012920.1:g.10A>G"})),
        ("gnomad", json!({"query":"NC_000019.9:g.38991276C>T"})),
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
    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(error["ok"], false);
    assert!(error.get("data").is_none());
    let (_, Json(found)) = reply(Ok(Fetched { source: "ClinVar", fetched_on: "2026-11-21".into(), value: vec![] }));
    assert_eq!(found, json!({"ok":true,"source":"ClinVar","fetched_on":"2026-11-21","data":[]}));
}

#[test]
fn reports_keep_the_labs_date_and_citations_separate_from_counted_evidence() {
    let xml = include_str!("../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    let variation = clinvar::parse_variation(xml).unwrap().unwrap();
    let submission =
        variation.submissions.into_iter().find(|s| s.last_evaluated.is_some() && !s.pubmed_ids.is_empty()).unwrap();
    let date = submission.last_evaluated.clone().unwrap();
    let pmid = submission.pubmed_ids[0].clone();
    let result = report(submission);
    let detail = result["detail"].as_str().unwrap();
    assert!(detail.contains(&date));
    assert!(detail.contains(&pmid));
    assert!(result.get("criteria").is_none());
}

#[test]
fn clinvar_variation_items_preserve_envelope_and_expose_structured_submissions() {
    let xml = include_str!("../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
    let variation = clinvar::parse_variation(xml).unwrap().unwrap();
    let items = variation_reports(variation, 17677);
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

#[test]
fn clingen_rows_preserve_disease_id_in_detail_and_field() {
    use classivar_sources::clingen;
    let result = clingen::ClinGenGene {
        symbol: "RYR1".into(),
        curations: vec![
            clingen::Curation {
                disease: "RYR1-related myopathy".into(),
                disease_id: "MONDO:0100150".into(),
                inheritance: "AR".into(),
                classification: "Definitive".into(),
                report_url: String::new(),
                classified_on: "2024-01-01".into(),
                expert_panel: "Congenital Myopathies".into(),
            },
            clingen::Curation {
                disease: "Unmapped disorder".into(),
                disease_id: String::new(),
                inheritance: "AD".into(),
                classification: "Limited".into(),
                report_url: String::new(),
                classified_on: "2024-02-01".into(),
                expert_panel: "Panel".into(),
            },
        ],
    };
    let rows = genes::clingen_rows(result);
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0]["disease_id"], "MONDO:0100150");
    assert!(rows[0]["detail"].as_str().unwrap().contains("MONDO:0100150"));
    assert!(rows[1].get("disease_id").is_none());
    assert!(!rows[1]["detail"].as_str().unwrap().contains("·  ·"));
}
