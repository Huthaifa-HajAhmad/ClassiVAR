//! Looking up facts from outside databases.
//!
//! Every lookup returns its source and the date it was fetched. A lookup that
//! fails is an error, never an empty answer: "could not check" must never look
//! like "nothing found". "Not found" is only reported when the service itself
//! says so, in the form it documents.
//!
//! Lookups block while they wait for the network. Call them from a background
//! thread, not from the screen.

// A panic would lose the curator's work, so errors are returned. Tests may still unwrap.
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used, clippy::panic))]

pub mod allele_registry;
pub mod clingen;
pub mod clinvar;
pub mod cspec;
#[cfg(test)]
mod damaged;
mod date;
mod finding;
pub mod g2p;
mod gene_terms;
pub mod gnomad;
#[cfg(not(feature = "recorded"))]
mod http;
pub mod panelapp;
mod place;
pub mod protvar;
#[cfg(feature = "recorded")]
mod recorded;
pub mod vep;

use std::time::SystemTime;

pub use finding::{Finding, GroupHemizygotes, HemizygoteCounts, Measure, PopulationCounts, Tool};
pub use gene_terms::Support;
#[cfg(not(feature = "recorded"))]
use http::{get, post_json};
#[cfg(feature = "recorded")]
use recorded::{get, post_json};

/// A value together with where it came from and when.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fetched<T> {
    pub source: &'static str,
    /// UTC date, as `YYYY-MM-DD`.
    pub fetched_on: String,
    pub value: T,
}

impl<T> Fetched<T> {
    fn now(source: &'static str, value: T) -> Self {
        Self { source, fetched_on: date::utc_date(SystemTime::now()), value }
    }
}

/// Today in UTC, as `YYYY-MM-DD`.
pub fn utc_today() -> String {
    date::utc_date(SystemTime::now())
}

/// The current year in UTC, for example 2026.
pub fn current_year() -> u16 {
    date::utc_date(SystemTime::now()).get(..4).and_then(|year| year.parse().ok()).unwrap_or(2000)
}

#[derive(Debug, thiserror::Error)]
pub enum SourceError {
    #[error("'{0}' is not a gene symbol (use letters, digits and hyphens, up to 20 characters)")]
    InvalidSymbol(String),
    #[error("could not reach the service: {0}")]
    Network(String),
    #[error("the service did not answer in time")]
    Timeout,
    #[error("the service is limiting requests (HTTP 429); try again later")]
    RateLimited,
    #[error("the service reported an error on its side (HTTP {0}); try again later")]
    ServerError(u16),
    #[error("the service refused the request (HTTP {0})")]
    Status(u16),
    #[error("the answer is larger than {0} bytes, so it was not read")]
    TooLarge(u64),
    #[error("the service sent an answer this program does not understand: {0}")]
    Unexpected(String),
    #[error("the service refused it: {0}")]
    Refused(String),
}

/// Is this text shaped like a gene symbol? Letters, digits and hyphens, up to 20
/// characters, ignoring spaces around it. The screen asks this before it starts a
/// lookup, so it can say what is wrong without waiting for the network.
pub fn is_gene_symbol(text: &str) -> bool {
    classivar_core::is_gene_symbol(text)
}

/// A gene symbol in upper case. Checking once here keeps odd text out of web addresses.
fn check_symbol(symbol: &str) -> Result<String, SourceError> {
    let symbol = symbol.trim().to_ascii_uppercase();
    if is_gene_symbol(&symbol) { Ok(symbol) } else { Err(SourceError::InvalidSymbol(symbol)) }
}

/// An answer from a service. Rate limits and server errors are retried and then
/// become errors. Every other status (200, 404, 403 ...) reaches the caller with
/// its body, and the caller decides what it means.
pub(crate) struct Reply {
    pub status: u16,
    pub body: String,
}

/// Like `get`, but any answer other than 2xx is an error. Use it when "not found" is not a normal answer.
pub(crate) fn get_ok(url: &str, query: &[(&str, &str)], accept: &str, max_bytes: u64) -> Result<String, SourceError> {
    let reply = get(url, query, accept, max_bytes)?;
    if (200..300).contains(&reply.status) { Ok(reply.body) } else { Err(SourceError::Status(reply.status)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn symbols_are_checked_and_normalised() {
        assert_eq!(check_symbol(" brca1 ").unwrap(), "BRCA1");
        assert_eq!(check_symbol("HLA-A").unwrap(), "HLA-A");
        assert!(check_symbol("").is_err());
        assert!(check_symbol("BRCA1&format=xml").is_err());
        assert!(check_symbol("A VERY LONG TEXT THAT IS NOT A GENE").is_err());
    }

    #[test]
    fn only_symbol_shaped_text_is_a_gene_symbol() {
        assert!(is_gene_symbol("BRCA1"));
        assert!(is_gene_symbol("NKX2-5"));
        assert!(is_gene_symbol(" c9orf72 "));
        assert!(!is_gene_symbol(""));
        assert!(!is_gene_symbol("   "));
        assert!(!is_gene_symbol("BRCA1; DROP"));
        assert!(!is_gene_symbol("a b"));
        assert!(!is_gene_symbol(&"A".repeat(21)));
    }

    #[test]
    fn the_current_year_is_plausible() {
        assert!(current_year() >= 2026);
    }
}
