//! Bounds shared by the ClinVar reader and saved cases.
/// The longest narrative text of an imported ClinVar record, in characters.
pub const MAX_NARRATIVE_CHARS: usize = 2_000;
/// The most valid PubMed IDs kept per imported ClinVar record.
pub const MAX_PUBMED_IDS: usize = 20;
/// The longest valid PubMed ID, in characters.
pub const MAX_PUBMED_ID_CHARS: usize = 12;

/// Is `id` a normalized positive base-10 PubMed ID within `MAX_PUBMED_ID_CHARS`?
pub fn is_valid_pubmed_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= MAX_PUBMED_ID_CHARS && !id.starts_with('0') && id.bytes().all(|b| b.is_ascii_digit())
}
