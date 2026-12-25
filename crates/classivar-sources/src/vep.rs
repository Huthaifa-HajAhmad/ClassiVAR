//! Ensembl VEP (the Variant Effect Predictor): what Ensembl already knows about
//! one exact small GRCh38 change. GRCh38 is the human reference genome
//! version this app checks against. The app reads two computer predictions (REVEL
//! and SpliceAI) for the transcript that matters most, and the PubMed papers that
//! cite the variant's dbSNP id (a public list of short variants, each with an `rs`
//! number). Frequencies come from gnomAD itself (`gnomad.rs`), never from here.
//!
//! Nothing here applies a criterion or gives points. Each finding is one source's
//! own number or text, with its source name. A prediction describes one transcript,
//! so its finding names that transcript.
//!
//! An empty list means the service answered and had no such data for this change.
//! A failed lookup is always an error.

use crate::SourceError;

mod read;
mod site;
#[cfg(test)]
mod tests;

const BASE: &str = "https://rest.ensembl.org";
/// One answer for one change is about 15 KB; a busy site with many transcripts can be larger.
const MAX_BYTES: u64 = 5 * 1024 * 1024;

use crate::Finding;
use crate::place::{Located, locate};
use classivar_core::variant::SmallChange;

/// Look up one checked small GRCh38 change. Run this on a background thread.
pub fn lookup(change: &SmallChange) -> Result<Vec<Finding>, SourceError> {
    let asked = locate(change)?;
    let query = [("mane", "1"), ("canonical", "1"), ("REVEL", "1"), ("SpliceAI", "1")];
    let reply = crate::get(&region_url(&asked), &query, "application/json", MAX_BYTES)?;
    read::read_reply(reply.status, &reply.body, &asked)
}

/// The address of the answer on the GRCh38 service (the default one). An insertion lies
/// between two bases, which Ensembl writes as an end just before the start.
fn region_url(asked: &Located) -> String {
    let (start, removed, added) = asked.placed.edit();
    let end = start + removed.len() as u64 - 1;
    format!("{BASE}/vep/human/region/{}:{start}-{end}:1/{}", asked.placed.chromosome(), site::allele(added))
}
