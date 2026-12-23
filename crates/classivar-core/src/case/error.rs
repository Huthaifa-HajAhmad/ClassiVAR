//! Why a saved case cannot be opened, in words the curator can act on.

use super::{CASE_FORMAT, MAX_CASE_INPUT_BYTES, MAX_RECORDS};
use crate::assess::AssessError;
use crate::variant::MAX_CODING_NAMES;

#[derive(Debug, thiserror::Error)]
pub enum CaseError {
    #[error("invalid review answers: {0}")]
    BadReview(String),
    #[error("this case file has a value that cannot be read: {0}")]
    BadField(String),
    #[error("this is not a ClassiVAR case file: {0}")]
    Parse(#[from] serde_json::Error),
    #[error(
        "this file uses layout version {0}, which this program does not know (it knows version {CASE_FORMAT}); it was probably saved by a newer ClassiVAR"
    )]
    UnknownFormat(u32),
    #[error("{place} is longer than {max} characters, so this cannot be a ClassiVAR case file")]
    TooLong { place: String, max: usize },
    #[error("the variant identity lists {0} RefSeq coding names and this program opens at most {MAX_CODING_NAMES}")]
    TooManyCodingNames(usize),
    #[error("this file holds {0} earlier records and this program opens at most {MAX_RECORDS}")]
    TooManyRecords(usize),
    #[error("this case file is larger than {MAX_CASE_INPUT_BYTES} bytes and cannot be read safely")]
    TooLarge,
    #[error("{place} cannot be scored with the current rules: {error}")]
    BadEvidence { place: String, error: AssessError },
}
