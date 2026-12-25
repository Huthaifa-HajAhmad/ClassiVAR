//! X and Y. Most people have two copies of the other chromosomes, but a person with one X
//! and one Y has a single copy of nearly everything on them. X and Y also share two regions
//! (PAR, the pseudoautosomal regions), where such a person has two copies again.

use classivar_core::variant::Placed;

use super::Subset;
use crate::{GroupHemizygotes, HemizygoteCounts, SourceError};

/// The two shared regions, PAR1 and PAR2, as positions on Y in GRCh38, and how much higher
/// the same place is on X. From the Genome Reference Consortium
/// (<https://www.ncbi.nlm.nih.gov/grc/human>). On X they are X:10001-2781479 and X:155701383-156030895.
const SHARED_ON_Y: [(&str, u64, u64, u64); 2] =
    [("PAR1", 10_001, 2_781_479, 0), ("PAR2", 56_887_903, 57_217_415, 98_813_480)];

/// gnomAD lists the shared regions under X only. For the same place on Y it answers
/// "Variant not found", which would look like a variant that nobody carries. A change that
/// only touches the edge of a region is refused too: a needless refusal is safe, a false "absent" is not.
pub(super) fn check_listed(allele: &Placed) -> Result<(), SourceError> {
    let (start, removed, _) = allele.edit();
    let first = allele.position();
    // An insertion lies between the base in front (`first`) and the next one (`start`).
    let last = start.saturating_add((removed.len() as u64).saturating_sub(1));
    let touched = SHARED_ON_Y.iter().find(|(_, from, to, _)| first <= *to && last >= *from);
    match touched {
        Some((name, _, _, shift)) if allele.chromosome() == "Y" => Err(SourceError::Refused(format!(
            "this change touches {name}, one of the two regions that X and Y share. gnomAD lists them under X only. Look the variant up at its place on X, near X:{}.",
            start + shift
        ))),
        _ => Ok(()),
    }
}

/// Do some people have only one copy of this place?
pub(super) fn has_single_copies(allele: &Placed, flags: &[String]) -> bool {
    matches!(allele.chromosome(), "X" | "Y") && !flags.iter().any(|flag| flag == "par")
}

/// The words for a finding. A missing count is never written as 0.
pub(super) fn hemizygote_text(count: Option<u64>) -> String {
    count.map_or(", hemizygotes not given".into(), |count| format!(", {count} hemizygotes"))
}

/// The count of the whole dataset and of each whole group. One missing group empties the
/// list, because the rest would look like all of them.
pub(super) fn hemizygote_counts(joint: &Subset) -> Result<HemizygoteCounts, SourceError> {
    let whole = || joint.populations.iter().filter(|group| group.is_whole());
    if whole().any(|group| group.hemizygote_count.is_some_and(|count| count > group.ac)) {
        return Err(SourceError::Unexpected("gnomAD counted more hemizygotes than alleles in a group".into()));
    }
    let counts: Option<Vec<_>> = whole()
        .map(|group| group.hemizygote_count.map(|count| GroupHemizygotes { id: group.id.clone(), count }))
        .collect();
    let mut groups = counts.unwrap_or_default();
    groups.retain(|group| group.count > 0);
    groups.sort_by_key(|group| std::cmp::Reverse(group.count));
    Ok(HemizygoteCounts { total: joint.hemizygote_count, groups })
}
