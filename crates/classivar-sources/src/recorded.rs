//! Recorded answers instead of the network, for the browser test of the lookup service.
//!
//! Each file in the folder `CLASSIVAR_RECORDED` holds one request and the real answer
//! to it. A request without a file fails, so a test never reaches a live service and
//! never reads a missing recording as "nothing found".

use std::path::Path;

use serde::Deserialize;

use crate::{Reply, SourceError};

#[derive(Deserialize)]
struct Recording {
    /// The address with its query, for example `https://example.org/api?q=RYR1`.
    request: String,
    /// The text that was sent, for a POST request.
    #[serde(default)]
    sent: Option<String>,
    status: u16,
    body: String,
}

pub(crate) fn get(url: &str, query: &[(&str, &str)], _accept: &str, _max_bytes: u64) -> Result<Reply, SourceError> {
    let query: Vec<String> = query.iter().map(|(key, value)| format!("{key}={value}")).collect();
    let request = if query.is_empty() { url.to_string() } else { format!("{url}?{}", query.join("&")) };
    find(&folder()?, &request, None)
}

pub(crate) fn post_json(url: &str, body: &str, _accept: &str, _max_bytes: u64) -> Result<Reply, SourceError> {
    find(&folder()?, url, Some(body))
}

fn folder() -> Result<String, SourceError> {
    std::env::var("CLASSIVAR_RECORDED").map_err(|_| SourceError::Network("CLASSIVAR_RECORDED names no folder".into()))
}

fn find(folder: impl AsRef<Path>, request: &str, sent: Option<&str>) -> Result<Reply, SourceError> {
    let unreadable = |error: std::io::Error| SourceError::Network(format!("recorded answers: {error}"));
    for file in std::fs::read_dir(folder).map_err(unreadable)? {
        let path = file.map_err(unreadable)?.path();
        if path.extension().is_none_or(|extension| extension != "json") {
            continue;
        }
        let text = std::fs::read_to_string(&path).map_err(unreadable)?;
        let recording: Recording = serde_json::from_str(&text)
            .map_err(|error| SourceError::Unexpected(format!("{}: {error}", path.display())))?;
        if recording.request == request && recording.sent.as_deref() == sent {
            return Ok(Reply { status: recording.status, body: recording.body });
        }
    }
    Err(SourceError::Network(format!("no recorded answer for {request} {}", sent.unwrap_or_default())))
}

#[cfg(test)]
mod tests {
    use super::*;

    const FOLDER: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/recorded");

    #[test]
    fn only_the_exact_request_gets_its_recorded_answer() {
        let ryr1 = "https://www.ebi.ac.uk/gene2phenotype/api/gene/RYR1/summary/";
        assert_eq!(find(FOLDER, ryr1, None).unwrap().status, 200);
        assert!(matches!(find(FOLDER, ryr1, Some("{}")), Err(SourceError::Network(_))));
        assert!(matches!(find(FOLDER, &ryr1.replace("RYR1", "BRCA1"), None), Err(SourceError::Network(_))));
    }
}
