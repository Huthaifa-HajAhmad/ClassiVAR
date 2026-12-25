//! Ensembl VEP (the Variant Effect Predictor): what Ensembl already knows about
//! one exact GRCh38 single-base change. GRCh38 is the human reference genome
//! version this app checks against. The app reads two computer predictions (REVEL
//! and SpliceAI) for the transcript that matters most, and the PubMed papers that
//! cite the variant's dbSNP id (a public list of short variants, each with an `rs`
//! number). Frequencies come from gnomAD itself (`gnomad.rs`), never from here.
//!
//! Nothing here applies a criterion or gives points. Each finding is one source's
//! own number or text, with its source name. A prediction describes one transcript,
//! so its finding names that transcript.
//!
//! An empty list means the service answered and had no such data for this base.
//! A failed lookup is always an error.

use crate::SourceError;

mod read;
#[cfg(test)]
mod tests;

const BASE: &str = "https://rest.ensembl.org";
/// One answer for one base is about 15 KB; a busy site with many transcripts can be larger.
const MAX_BYTES: u64 = 5 * 1024 * 1024;

use crate::Finding;
use classivar_core::variant::Substitution;

/// Look up one checked GRCh38 single-base change. Run this on a background thread.
pub fn lookup(snv: Substitution) -> Result<Vec<Finding>, SourceError> {
    let query = [("mane", "1"), ("canonical", "1"), ("REVEL", "1"), ("SpliceAI", "1")];
    let reply = crate::get(&region_url(&snv), &query, "application/json", MAX_BYTES)?;
    read::read_reply(reply.status, &reply.body, &snv)
}

/// The address of the one-base answer on the GRCh38 service (the default one).
fn region_url(snv: &Substitution) -> String {
    format!("{BASE}/vep/human/region/{}:{}-{}:1/{}", snv.chromosome(), snv.position(), snv.position(), snv.alternate())
}
