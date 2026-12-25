use crate::{Fetched, SourceError};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Specification {
    pub id: String,
    pub title: String,
    pub version: String,
    pub diseases: Vec<String>,
}

const BASE: &str = "https://cspec.genome.network/cspec";
const CAP: u64 = 4 * 1024 * 1024;
/// Bound untrusted registry text before rendering or constructing a URL.
const MAX_TEXT: usize = 2_000;

#[derive(serde::Deserialize)]
struct Envelope<T> {
    data: T,
}
#[derive(serde::Deserialize)]
struct Gene {
    #[serde(rename = "entId")]
    symbol: String,
    #[serde(rename = "ldFor", default)]
    links: GeneLinks,
}
#[derive(serde::Deserialize, Default)]
struct GeneLinks {
    #[serde(rename = "SequenceVariantInterpretation", default)]
    specs: Vec<Id>,
}
#[derive(serde::Deserialize)]
struct Id {
    #[serde(rename = "entId")]
    id: String,
}
#[derive(serde::Deserialize)]
struct Document {
    #[serde(rename = "entId")]
    id: String,
    #[serde(rename = "entContent")]
    content: Content,
    ld: Diseases,
}
#[derive(serde::Deserialize)]
struct Content {
    title: String,
    version: String,
    states: Vec<State>,
}
#[derive(serde::Deserialize)]
struct State {
    current: bool,
    name: String,
}
#[derive(serde::Deserialize)]
struct Diseases {
    #[serde(rename = "Disease", default)]
    diseases: Vec<Disease>,
}
#[derive(serde::Deserialize)]
struct Disease {
    #[serde(rename = "entContent")]
    content: DiseaseName,
}
#[derive(serde::Deserialize)]
struct DiseaseName {
    name: String,
}

fn decode<T: serde::de::DeserializeOwned>(body: &str) -> Result<T, SourceError> {
    serde_json::from_str(body).map_err(|e| SourceError::Unexpected(e.to_string()))
}

fn bounded(text: &str) -> String {
    text.trim().chars().take(MAX_TEXT).collect()
}

fn document_row(doc: Document) -> Result<Option<Specification>, SourceError> {
    if !doc.content.states.iter().any(|s| s.current && s.name == "Released") {
        return Ok(None);
    }
    let id = bounded(&doc.id);
    let version = bounded(&doc.content.version);
    // Output identifiers are rendered as text and URL components; reject controls/empty values.
    if id.is_empty() || version.is_empty() || id.chars().any(char::is_control) || version.chars().any(char::is_control)
    {
        return Err(SourceError::Unexpected("a released specification has an invalid id or version".into()));
    }
    Ok(Some(Specification {
        id,
        title: bounded(&doc.content.title),
        version,
        diseases: doc
            .ld
            .diseases
            .into_iter()
            .map(|d| bounded(&d.content.name))
            .filter(|name| !name.is_empty())
            .collect(),
    }))
}

/// The ids of the specifications that the registry links to this gene.
fn specification_ids(body: &str, symbol: &str) -> Result<Vec<String>, SourceError> {
    let gene = decode::<Envelope<Gene>>(body)?.data;
    if gene.symbol != symbol {
        return Err(SourceError::Unexpected("different gene returned".into()));
    }
    Ok(gene.links.specs.into_iter().map(|spec| spec.id).collect())
}

/// The released specifications among the ones that were asked for. A missing one is an error.
fn released(body: &str, asked: &[String]) -> Result<Vec<Specification>, SourceError> {
    let docs = decode::<Envelope<Vec<Document>>>(body)?.data;
    if !asked.iter().all(|id| docs.iter().any(|d| &d.id == id)) {
        return Err(SourceError::Unexpected("missing specification in registry response".into()));
    }
    let rows = docs.into_iter().filter(|doc| asked.contains(&doc.id)).map(document_row);
    rows.filter_map(Result::transpose).collect()
}

/// Percent-encode one untrusted URL component (RFC 3986 unreserved characters are kept).
fn url_component(text: &str) -> String {
    let mut out = String::new();
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            out.push(char::from(byte));
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

/// Construct a CSpec document URL without allowing id/version to inject query/path structure.
pub fn specification_url(spec: &Specification) -> String {
    format!(
        "https://cspec.genome.network/cspec/ui/svi/doc/{}?version={}",
        url_component(&spec.id),
        url_component(&spec.version)
    )
}

pub fn lookup_gene(symbol: &str) -> Result<Fetched<Vec<Specification>>, SourceError> {
    let symbol = crate::check_symbol(symbol)?;
    let url = format!("{BASE}/Gene/id/{symbol}");
    let reply =
        crate::get(&url, &[("types", "SequenceVariantInterpretation"), ("detail", "med")], "application/json", CAP)?;
    let found = |rows| Fetched::now("ClinGen CSpec", rows);
    if reply.status == 404 {
        let error: serde_json::Value = decode(&reply.body)?;
        if error.pointer("/status/msg").and_then(|v| v.as_str())
            == Some(&format!("Bad Entity - No 'Gene' entity found with identifier '{symbol}'"))
        {
            return Ok(found(Vec::new()));
        }
    }
    if reply.status != 200 {
        return Err(SourceError::Status(reply.status));
    }
    let ids = specification_ids(&reply.body, &symbol)?;
    let mut rows = Vec::new();
    for batch in ids.chunks(20) {
        let body = crate::get_ok(
            &format!("{BASE}/SequenceVariantInterpretation/id"),
            &[("ids", &batch.join(",")), ("types", "Disease"), ("detail", "high")],
            "application/json",
            CAP,
        )?;
        rows.extend(released(&body, batch)?);
    }
    Ok(found(rows))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn document(id: &str, version: &str, current: bool, state: &str) -> Document {
        Document {
            id: id.into(),
            content: Content {
                title: "A specification".into(),
                version: version.into(),
                states: vec![State { current, name: state.into() }],
            },
            ld: Diseases { diseases: Vec::new() },
        }
    }

    #[test]
    fn only_released_current_documents_become_bounded_specifications() {
        let released = document_row(document("GN001", "1", true, "Released")).unwrap().unwrap();
        assert_eq!((released.id.as_str(), released.version.as_str()), ("GN001", "1"));
        assert!(document_row(document("GN001", "1", false, "Released")).unwrap().is_none());
        assert!(document_row(document("GN001", "1", true, "Draft")).unwrap().is_none());
        assert!(document_row(document("", "1", true, "Released")).is_err());
        assert!(document_row(document("GN001", "", true, "Released")).is_err());
        let long = "x".repeat(MAX_TEXT + 10);
        assert_eq!(document_row(document("GN001", &long, true, "Released")).unwrap().unwrap().version.len(), MAX_TEXT);
    }

    #[test]
    fn specification_urls_percent_encode_untrusted_components() {
        let spec = Specification {
            id: "GN001?x=1#frag".into(),
            title: "t".into(),
            version: "1&other=2".into(),
            diseases: Vec::new(),
        };
        assert_eq!(
            specification_url(&spec),
            "https://cspec.genome.network/cspec/ui/svi/doc/GN001%3Fx%3D1%23frag?version=1%26other%3D2"
        );
    }

    /// The answer inside a recording of the real registry.
    fn recorded(file: &str) -> String {
        let recording: serde_json::Value = serde_json::from_str(file).unwrap();
        recording["body"].as_str().unwrap().to_string()
    }

    #[test]
    fn damaged_answers_are_refused_or_read_without_a_panic() {
        let gene = recorded(include_str!("../tests/recorded/cspec-gene.json"));
        let documents = recorded(include_str!("../tests/recorded/cspec-documents.json"));
        let ids = specification_ids(&gene, "RYR1").unwrap();
        assert!(!released(&documents, &ids).unwrap().is_empty());
        assert!(specification_ids(&gene, "BRCA1").is_err(), "the answer is about another gene");
        assert!(released(&documents, &["GN000".to_string()]).is_err(), "the specification is missing");
        crate::damaged::survives(&gene, |body| specification_ids(body, "RYR1").is_ok());
        crate::damaged::survives(&documents, |body| released(body, &ids).is_ok());
    }

    #[test]
    #[ignore = "calls the public ClinGen specification registry"]
    fn live_ryr1_specifications_include_myopathy_and_malignant_hyperthermia() {
        let specs = super::lookup_gene("RYR1").unwrap().value;
        for disease in ["myopathy", "malignant hyperthermia"] {
            assert!(specs.iter().flat_map(|s| &s.diseases).any(|s| s.to_lowercase().contains(disease)));
        }
        assert!(super::lookup_gene("ZZZZNO").unwrap().value.is_empty());
    }
}
