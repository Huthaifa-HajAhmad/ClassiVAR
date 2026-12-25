//! The changes that the frequency and prediction services can be asked about: one changed
//! base, or a small insertion, deletion or duplication, on a GRCh38 chromosome.

use super::Substitution;

/// Longest insertion, deletion or duplication, in bases. From 50 bases on, a change
/// counts as a structural variant, and gnomAD keeps those in a separate dataset.
pub const MAX_INDEL_BASES: u64 = 49;

/// Bases read before the change. A repeat longer than this cannot be placed.
const BASES_BEFORE: u64 = 1000;

/// Bases read after the change. dbSNP writes the whole repeat around a change, and its
/// bases are compared with the genome.
const BASES_AFTER: u64 = 200;

/// One small change, as the Allele Registry names it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum SmallChange {
    Substitution(Substitution),
    Indel(Indel),
}

/// A small insertion, deletion or duplication ("indel").
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Indel {
    pub(super) chromosome: &'static str,
    /// The first and last named base. For an insertion, the two bases beside it.
    pub(super) start: u64,
    pub(super) end: u64,
    pub(super) kind: IndelKind,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) enum IndelKind {
    Deletion,
    Duplication,
    Insertion(String),
}

impl SmallChange {
    /// Read genomic HGVS, such as `NC_000017.11:g.43057065dup`. Every other form gives None.
    /// A combined change (`delins`) is one of them: gnomAD lists its parts as separate
    /// variants, so "not found" there would not mean that nobody carries it.
    pub fn from_grch38(hgvs: &str) -> Option<Self> {
        if let Some(substitution) = Substitution::from_grch38(hgvs) {
            return Some(Self::Substitution(substitution));
        }
        let (id, change) = hgvs.split_once(":g.")?;
        let chromosome = super::accessions::grch38_chromosome(id)?;
        let (place, kind) = if let Some(place) = change.strip_suffix("del") {
            (place, IndelKind::Deletion)
        } else if let Some(place) = change.strip_suffix("dup") {
            (place, IndelKind::Duplication)
        } else {
            let (place, bases) = change.split_once("ins")?;
            (place, IndelKind::Insertion(bases.to_string()))
        };
        let (start, end) = match place.split_once('_') {
            Some((start, end)) => (position(start)?, position(end)?),
            None => (position(place)?, position(place)?),
        };
        let fits = match &kind {
            IndelKind::Insertion(bases) => {
                start.checked_add(1) == Some(end)
                    && (1..=MAX_INDEL_BASES).contains(&(bases.len() as u64))
                    && bases.bytes().all(|base| b"ACGT".contains(&base))
            }
            _ => start <= end && end - start < MAX_INDEL_BASES,
        };
        fits.then_some(Self::Indel(Indel { chromosome, start, end, kind }))
    }
}

impl Indel {
    pub fn chromosome(&self) -> &'static str {
        self.chromosome
    }

    /// The first and last genome base needed to place this change and to compare records with it.
    pub fn bases_needed(&self) -> (u64, u64) {
        (self.start.saturating_sub(BASES_BEFORE).max(1), self.end + BASES_AFTER)
    }
}

/// A genome position. The longest chromosome has about 249 million bases, so `u32` holds each one.
pub(super) fn position(text: &str) -> Option<u64> {
    let plain = !text.starts_with('0') && text.bytes().all(|b| b.is_ascii_digit());
    plain.then(|| text.parse::<u32>().ok().map(u64::from))?
}

impl std::fmt::Display for SmallChange {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let Indel { chromosome, start, end, kind } = match self {
            Self::Substitution(substitution) => return substitution.fmt(f),
            Self::Indel(indel) => indel,
        };
        write!(f, "chr{chromosome}:g.{start}")?;
        if start != end {
            write!(f, "_{end}")?;
        }
        match kind {
            IndelKind::Deletion => write!(f, "del"),
            IndelKind::Duplication => write!(f, "dup"),
            IndelKind::Insertion(bases) => write!(f, "ins{bases}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::SmallChange;

    #[test]
    fn small_changes_are_read_and_shown_as_the_registry_writes_them() {
        for (id, change) in [
            ("NC_000019.10", "chr19:g.38500636C>T"),
            ("NC_000017.11", "chr17:g.43057065dup"),
            ("NC_000007.14", "chr7:g.117559592_117559594del"),
            ("NC_000023.11", "chrX:g.100_101insACGT"),
            ("NC_000001.11", "chr1:g.101_149dup"),
        ] {
            let hgvs = format!("{id}:{}", change.split_once(':').unwrap().1);
            assert_eq!(SmallChange::from_grch38(&hgvs).unwrap().to_string(), change);
        }
    }

    #[test]
    fn a_change_that_gnomad_cannot_answer_for_is_not_read() {
        for invalid in [
            "NC_000017.10:g.41209082dup",      // GRCh37
            "NC_012920.1:g.100del",            // mitochondrial
            "NC_000001.11:g.101_150del",       // 50 bases: a structural variant
            "NC_000001.11:g.100_101delinsTT",  // combined change
            "NC_000001.11:g.100delinsTT",      // combined change
            "NC_000001.11:g.100_102insA",      // not two neighbours
            "NC_000001.11:g.100insA",          // one base only
            "NC_000001.11:g.100_101ins",       // nothing inserted
            "NC_000001.11:g.100_101ins(50)",   // length without bases
            "NC_000001.11:g.100_101insN",      // unknown base
            "NC_000001.11:g.100_101insa",      // lower case
            "NC_000001.11:g.101_100del",       // reversed
            "NC_000001.11:g.(100_200)_300del", // uncertain ends
            "NC_000001.11:g.0del",
            "NC_000001.11:g.del",
            "NC_000001.11:g.18446744073709551615_1insA",
            "NC_000001.11:g.100_101inv",
        ] {
            assert!(SmallChange::from_grch38(invalid).is_none(), "{invalid}");
        }
        let longest = format!("NC_000001.11:g.100_101ins{}", "A".repeat(49));
        assert!(SmallChange::from_grch38(&longest).is_some());
        assert!(SmallChange::from_grch38(&format!("{longest}A")).is_none());
        for (change, read) in [("101_149del", true), ("101_150dup", false), ("100_100del", true), ("1dup", true)] {
            assert_eq!(SmallChange::from_grch38(&format!("NC_000001.11:g.{change}")).is_some(), read, "{change}");
        }
    }
}
