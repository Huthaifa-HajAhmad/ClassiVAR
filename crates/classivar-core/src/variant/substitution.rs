//! An exact, single-base change from a GRCh38 chromosome name returned by the registry.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Substitution {
    chromosome: &'static str,
    position: u64,
    reference: &'static str,
    alternate: &'static str,
}

impl Substitution {
    pub fn from_grch38(hgvs: &str) -> Option<Self> {
        let (id, change) = hgvs.split_once(":g.")?;
        let chromosome = super::accessions::grch38_chromosome(id)?;
        let (left, right) = change.split_once('>')?;
        let (position, base) = left.split_at_checked(left.len().checked_sub(1)?)?;
        if base == right {
            return None;
        }
        let bases = ["A", "C", "G", "T"];
        Some(Self {
            chromosome,
            position: super::small_change::position(position)?,
            reference: bases.into_iter().find(|b| *b == base)?,
            alternate: bases.into_iter().find(|b| *b == right)?,
        })
    }
    pub fn chromosome(self) -> &'static str {
        self.chromosome
    }
    pub fn position(self) -> u64 {
        self.position
    }
    pub fn reference(self) -> &'static str {
        self.reference
    }
    pub fn alternate(self) -> &'static str {
        self.alternate
    }
}

impl std::fmt::Display for Substitution {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "chr{}:g.{}{}>{}", self.chromosome, self.position, self.reference, self.alternate)
    }
}

#[cfg(test)]
mod tests {
    use super::Substitution;
    #[test]
    fn only_unambiguous_nuclear_grch38_substitutions_can_leave_the_app() {
        let snv = Substitution::from_grch38("NC_000019.10:g.38500636C>T").unwrap();
        assert_eq!(snv.chromosome(), "19");
        assert_eq!(snv.position(), 38500636);
        assert_eq!((snv.reference(), snv.alternate()), ("C", "T"));
        for invalid in [
            "NC_000019.9:g.38991276C>T",
            "NC_000017.11:g.43057065dup",
            "NC_000019.10:g.38500636C>C",
            "NC_000019.10:g.38500636C>TT",
            "NC_000019.10:g.0C>T",
            "NC_000019.10:g.38500636C>T?",
            "NC_000019.10:g.38500636N>T",
            "NC_012920.1:g.10A>G",
            "NC_000019.10:g.3π>T",
            "NC_000019.10:g.+23A>T",
            "NC_000019.10:g.A>T",
            "NC_000019.10:g.18446744073709551615A>T",
        ] {
            assert!(Substitution::from_grch38(invalid).is_none(), "{invalid}");
        }
    }
}
