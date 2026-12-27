//! One position for one change. Inside a repeat, the same deletion can be written at
//! several positions: HGVS names the last one, gnomAD the first one. gnomAD answers
//! "not found" for any other, which would look like a variant that nobody carries. So a
//! change is moved to the first position, against the bases of the genome itself.

use super::Substitution;
use super::small_change::{Indel, IndelKind};

/// A change at the first position where it can be written, with the bases before and
/// after it as gnomAD writes them: `17-43057062-T-TG`.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Placed {
    chromosome: &'static str,
    position: u64,
    reference: String,
    alternate: String,
}

/// A stretch of the genome on the forward strand.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GenomeBases {
    start: u64,
    bases: String,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PlacementProblem {
    /// The repeat, or the change, reaches past the bases that were read.
    OutsideBases,
    /// The genome has an unknown base (`N`) there.
    UnknownBase,
}

impl From<Substitution> for Placed {
    fn from(change: Substitution) -> Self {
        Self {
            chromosome: change.chromosome(),
            position: change.position(),
            reference: change.reference().into(),
            alternate: change.alternate().into(),
        }
    }
}

impl Placed {
    pub fn chromosome(&self) -> &'static str {
        self.chromosome
    }

    /// The position in `id`. For an insertion or deletion, the shared base in front.
    pub fn position(&self) -> u64 {
        self.position
    }

    /// The name gnomAD uses.
    pub fn id(&self) -> String {
        format!("{}-{}-{}-{}", self.chromosome, self.position, self.reference, self.alternate)
    }

    /// Only what changes, without the shared base in front: first position, removed
    /// bases, added bases. An insertion removes nothing, a deletion adds nothing.
    pub fn edit(&self) -> (u64, &str, &str) {
        if self.reference.len() == self.alternate.len() {
            (self.position, &self.reference, &self.alternate)
        } else {
            (self.position + 1, &self.reference[1..], &self.alternate[1..])
        }
    }
}

impl GenomeBases {
    /// Bases from `start` on. None when the text holds anything but A, C, G, T and N.
    pub fn new(start: u64, bases: &str) -> Option<Self> {
        bases.bytes().all(|base| b"ACGTN".contains(&base)).then(|| Self { start, bases: bases.into() })
    }

    pub fn text(&self) -> &str {
        &self.bases
    }

    pub fn place(&self, indel: &Indel) -> Result<Placed, PlacementProblem> {
        let Indel { chromosome, start, end, kind } = indel;
        match kind {
            IndelKind::Deletion => self.place_edit(chromosome, *start, self.between(*start, *end)?, ""),
            IndelKind::Duplication => self.place_edit(chromosome, end + 1, "", self.between(*start, *end)?),
            IndelKind::Insertion(bases) => self.place_edit(chromosome, *end, "", bases),
        }
    }

    /// Place an insertion or deletion that a service wrote its own way, such as `GGG` to
    /// `GGGG`. None when it is neither, when the genome has other bases than `removed`
    /// there, or when these bases do not reach it.
    pub fn same_change(&self, chromosome: &'static str, start: u64, removed: &str, added: &str) -> Option<Placed> {
        let last = start.checked_add(removed.len() as u64)?.checked_sub(1)?;
        let in_genome = removed.is_empty() || self.between(start, last).ok()? == removed;
        if !in_genome || !added.bytes().all(|base| b"ACGT".contains(&base)) {
            return None;
        }
        let shared_end = removed.bytes().rev().zip(added.bytes().rev()).take_while(|(a, b)| a == b).count();
        let removed = removed.get(..removed.len() - shared_end)?;
        let added = added.get(..added.len() - shared_end)?;
        let shared_start = removed.bytes().zip(added.bytes()).take_while(|(a, b)| a == b).count();
        let start = start.checked_add(shared_start as u64)?;
        let (removed, added) = (removed.get(shared_start..)?, added.get(shared_start..)?);
        (removed.is_empty() != added.is_empty()).then(|| self.place_edit(chromosome, start, removed, added).ok())?
    }

    /// Move the change left while the base before it equals its own last base: the
    /// resulting sequence stays the same. One of `removed` and `added` is empty.
    fn place_edit(
        &self,
        chromosome: &'static str,
        mut start: u64,
        removed: &str,
        added: &str,
    ) -> Result<Placed, PlacementProblem> {
        let mut changed: std::collections::VecDeque<char> = removed.chars().chain(added.chars()).collect();
        let before = loop {
            let before = self.base(start.saturating_sub(1))?;
            if changed.back() != Some(&before) {
                break before;
            }
            changed.rotate_right(1);
            start -= 1;
        };
        let changed: String = std::iter::once(before).chain(changed).collect();
        let before = before.to_string();
        let (reference, alternate) = if added.is_empty() { (changed, before) } else { (before, changed) };
        Ok(Placed { chromosome, position: start - 1, reference, alternate })
    }

    fn base(&self, position: u64) -> Result<char, PlacementProblem> {
        self.between(position, position)?.chars().next().ok_or(PlacementProblem::OutsideBases)
    }

    fn between(&self, first: u64, last: u64) -> Result<&str, PlacementProblem> {
        let at = |position: u64| position.checked_sub(self.start).and_then(|at| usize::try_from(at).ok());
        let bases = match (at(first), at(last)) {
            (Some(first), Some(last)) => self.bases.get(first..=last),
            _ => None,
        };
        let bases = bases.ok_or(PlacementProblem::OutsideBases)?;
        if bases.contains('N') { Err(PlacementProblem::UnknownBase) } else { Ok(bases) }
    }
}

#[cfg(test)]
mod tests {
    use super::super::SmallChange;
    use super::*;

    /// The real GRCh38 bases around two published variants, from Ensembl.
    fn brca1() -> GenomeBases {
        GenomeBases::new(43057050, "ACCTTTCTGTCCTGGGATTCTCTTGC").unwrap()
    }
    fn cftr() -> GenomeBases {
        GenomeBases::new(117559585, "ATATCATCTTTGGTGT").unwrap()
    }

    fn place(bases: &GenomeBases, hgvs: &str) -> Result<Placed, PlacementProblem> {
        match SmallChange::from_grch38(hgvs).unwrap() {
            SmallChange::Indel(indel) => bases.place(&indel),
            SmallChange::Substitution(_) => panic!("{hgvs} is no indel"),
        }
    }

    #[test]
    fn published_indels_get_the_name_that_gnomad_uses() {
        // BRCA1 c.5266dup and CFTR p.Phe508del. The Allele Registry links both to these gnomAD ids.
        let dup = place(&brca1(), "NC_000017.11:g.43057065dup").unwrap();
        assert_eq!(dup.id(), "17-43057062-T-TG");
        assert_eq!(dup.edit(), (43057063, "", "G"));
        let del = place(&cftr(), "NC_000007.14:g.117559592_117559594del").unwrap();
        assert_eq!(del.id(), "7-117559590-ATCT-A");
        assert_eq!(del.edit(), (117559591, "TCT", ""));
    }

    #[test]
    fn every_way_to_write_one_change_gets_one_place() {
        let bases = GenomeBases::new(100, "GTACACACT").unwrap(); // three AC units from 102
        for same in ["102_103del", "103_104del", "104_105del", "106_107del"] {
            assert_eq!(place(&bases, &format!("NC_000001.11:g.{same}")).unwrap().id(), "1-101-TAC-T", "{same}");
        }
        for same in ["102_103dup", "106_107dup", "107_108insAC", "101_102insAC", "102_103insCA"] {
            assert_eq!(place(&bases, &format!("NC_000001.11:g.{same}")).unwrap().id(), "1-101-T-TAC", "{same}");
        }
    }

    #[test]
    fn a_repeat_past_the_bases_or_an_unknown_base_is_a_problem_never_a_guess() {
        let repeat = GenomeBases::new(100, "AAAAAA").unwrap();
        assert_eq!(place(&repeat, "NC_000001.11:g.105del"), Err(PlacementProblem::OutsideBases));
        assert_eq!(place(&repeat, "NC_000001.11:g.105_106del"), Err(PlacementProblem::OutsideBases));
        let first_base = GenomeBases::new(1, "ACGT").unwrap();
        assert_eq!(place(&first_base, "NC_000001.11:g.1del"), Err(PlacementProblem::OutsideBases));
        let unknown = GenomeBases::new(100, "ANAC").unwrap();
        assert_eq!(place(&unknown, "NC_000001.11:g.102del"), Err(PlacementProblem::UnknownBase));
        assert!(GenomeBases::new(1, "ACGU").is_none());
    }

    #[test]
    fn a_change_written_with_its_whole_repeat_is_recognised() {
        let dup = place(&brca1(), "NC_000017.11:g.43057065dup").ok();
        assert_eq!(brca1().same_change("17", 43057063, "GGG", "GGGG"), dup, "dbSNP rs80357906");
        assert_ne!(brca1().same_change("17", 43057063, "GGG", "GGGGG"), dup);
        assert_ne!(brca1().same_change("17", 43057063, "GGG", "GG"), dup);
        assert_eq!(brca1().same_change("17", 43057063, "GGG", "GAG"), None, "one base changed");
        assert_eq!(brca1().same_change("17", 43057063, "GGG", "GGG"), None, "no change");
        let del = place(&cftr(), "NC_000007.14:g.117559592_117559594del").ok();
        assert_eq!(cftr().same_change("7", 117559591, "TCTT", "T"), del, "dbSNP rs113993960");
        assert_ne!(cftr().same_change("7", 117559591, "TCTT", "TCTTCTT"), del);
    }

    #[test]
    fn a_record_with_other_bases_than_the_genome_is_never_the_same_change() {
        for (start, removed, added) in [(43057063, "CCC", "CCCG"), (43057064, "GGG", "GGGG"), (43057063, "GGG", "GGGg")]
        {
            assert_eq!(brca1().same_change("17", start, removed, added), None, "{start} {removed}/{added}");
        }
        assert_eq!(cftr().same_change("7", 117559591, "TCTA", "A"), None);
        let bases = GenomeBases::new(100, "AGCA").unwrap();
        assert_eq!(bases.same_change("1", 102, "G", ""), None);
        assert_eq!(bases.same_change("1", 101, "é", "©"), None);
        assert_eq!(bases.same_change("1", 0, "", "G"), None);
        assert_eq!(bases.same_change("1", u64::MAX, "GG", "G"), None);
        assert_eq!(bases.same_change("1", 103, "AT", "A"), None, "past the bases that were read");
    }
}
