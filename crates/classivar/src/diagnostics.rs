//! Local timing and outcome events for the sources: the gene lookups, the
//! variant check and the ClinVar import.
//!
//! Off unless the program starts with `CLASSIVAR_DIAGNOSTICS=1`. When it is on,
//! each source answer adds one line to `diagnostics.log` in the settings folder,
//! next to `crash.log`. Nothing is sent anywhere. A line holds the source's fixed
//! name, whether it answered or which kind of failure it gave, how long it took
//! and the program version. It never holds a gene, a variant, a condition or
//! any other text the curator typed.

use std::ffi::OsStr;
use std::time::{Duration, Instant};

use classivar_sources::SourceError;

use crate::crash_log;

const SWITCH: &str = "CLASSIVAR_DIAGNOSTICS";
const FILE_NAME: &str = "diagnostics.log";

/// What a source gave back, without any text from the answer.
#[derive(Debug, PartialEq, Eq)]
enum Outcome {
    Answered,
    /// The short name of the kind of failure, such as "timeout".
    Failed(&'static str),
}

/// Run one source call, record its outcome and how long it took, and return its result unchanged.
pub(crate) fn timed<T>(source: &'static str, work: impl FnOnce() -> Result<T, SourceError>) -> Result<T, SourceError> {
    let started = Instant::now();
    let result = work();
    record(source, outcome_of(&result), started.elapsed());
    result
}

fn outcome_of<T>(result: &Result<T, SourceError>) -> Outcome {
    match result {
        Ok(_) => Outcome::Answered,
        Err(error) => Outcome::Failed(failure_kind(error)),
    }
}

fn failure_kind(error: &SourceError) -> &'static str {
    match error {
        SourceError::InvalidSymbol(_) => "invalid_symbol",
        SourceError::Network(_) => "network",
        SourceError::Timeout => "timeout",
        SourceError::RateLimited => "rate_limited",
        SourceError::ServerError(_) => "server_error",
        SourceError::Status(_) => "http_status",
        SourceError::TooLarge(_) => "too_large",
        SourceError::Unexpected(_) => "unexpected_answer",
        SourceError::Refused(_) => "refused",
    }
}

/// Only the value `1` switches diagnostics on, so an empty or stray value keeps them off.
fn opted_in(value: Option<&OsStr>) -> bool {
    value == Some(OsStr::new("1"))
}

fn record(source: &'static str, outcome: Outcome, took: Duration) {
    if !opted_in(std::env::var_os(SWITCH).as_deref()) {
        return;
    }
    let Some(dir) = crash_log::folder() else { return };
    // A log line that cannot be written is dropped: diagnostics must never fail a lookup.
    let _ = crash_log::append_capped(&dir.join(FILE_NAME), &format!("{}\n", event_line(source, &outcome, took)));
}

fn event_line(source: &str, outcome: &Outcome, took: Duration) -> String {
    let (outcome, error) = match outcome {
        Outcome::Answered => ("answered", None),
        Outcome::Failed(kind) => ("failed", Some(*kind)),
    };
    serde_json::json!({
        "event": "source",
        "source": source,
        "outcome": outcome,
        "error": error,
        "ms": took.as_millis(),
        "app": env!("CARGO_PKG_VERSION"),
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::ffi::OsStr;
    use std::time::Duration;

    use classivar_sources::SourceError;

    use super::{Outcome, event_line, failure_kind, opted_in, outcome_of};

    fn parsed(line: &str) -> serde_json::Value {
        serde_json::from_str(line).expect("each event is one JSON line")
    }

    #[test]
    fn only_the_value_one_switches_diagnostics_on() {
        assert!(opted_in(Some(OsStr::new("1"))));
        assert!(!opted_in(None), "unset means off");
        for value in ["", "0", "true", "yes"] {
            assert!(!opted_in(Some(OsStr::new(value))), "{value:?} does not switch it on");
        }
    }

    #[test]
    fn a_failed_event_names_its_source_outcome_and_time_and_nothing_else() {
        let event = parsed(&event_line("clingen", &Outcome::Failed("timeout"), Duration::from_millis(1500)));
        assert_eq!(event["event"], "source");
        assert_eq!(event["source"], "clingen");
        assert_eq!(event["outcome"], "failed");
        assert_eq!(event["error"], "timeout");
        assert_eq!(event["ms"], 1500);
        let mut keys: Vec<&str> = event.as_object().expect("an object").keys().map(String::as_str).collect();
        keys.sort_unstable();
        assert_eq!(keys, ["app", "error", "event", "ms", "outcome", "source"]);
    }

    #[test]
    fn an_answered_event_has_no_error_name() {
        let event = parsed(&event_line("g2p", &Outcome::Answered, Duration::from_millis(3)));
        assert_eq!(event["outcome"], "answered");
        assert!(event["error"].is_null());
    }

    #[test]
    fn every_kind_of_source_failure_has_its_own_short_name() {
        let errors = [
            SourceError::InvalidSymbol("X".into()),
            SourceError::Network("down".into()),
            SourceError::Timeout,
            SourceError::RateLimited,
            SourceError::ServerError(503),
            SourceError::Status(404),
            SourceError::TooLarge(10),
            SourceError::Unexpected("odd".into()),
            SourceError::Refused("no".into()),
        ];
        let names: BTreeSet<&str> = errors.iter().map(failure_kind).collect();
        assert_eq!(names.len(), errors.len(), "two kinds share a name: {names:?}");
        assert!(names.iter().all(|name| name.chars().all(|c| c.is_ascii_lowercase() || c == '_')));
    }

    #[test]
    fn an_answer_is_answered_and_a_failure_keeps_its_kind() {
        assert_eq!(outcome_of::<u8>(&Ok(1)), Outcome::Answered);
        assert_eq!(outcome_of::<u8>(&Err(SourceError::Timeout)), Outcome::Failed("timeout"));
    }
}
