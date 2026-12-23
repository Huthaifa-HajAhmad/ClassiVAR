//! The gene and the protein change a description names beside the variant itself.
//! `parse` drops both, because the lookup does not need them; a screen can still
//! offer them to the curator.

use super::notation::is_symbol;

/// The gene in brackets, as ClinVar writes it: `NM_000540.3(RYR1):c.7354C>T` gives `RYR1`.
pub fn bracketed_gene(text: &str) -> Option<String> {
    let reference = text.split_once("):")?.0;
    let symbol = reference.rsplit_once('(')?.1;
    (is_symbol(symbol) && super::Build::from_token(symbol).is_none()).then(|| symbol.to_ascii_uppercase())
}

/// The protein change after the variant: `NM_000540.3:c.7354C>T (p.Arg2452Trp)` gives `p.Arg2452Trp`.
pub fn trailing_protein(text: &str) -> Option<&str> {
    let (_, rest) = text.trim().split_once(char::is_whitespace)?;
    let protein = rest.trim_start().strip_prefix('(')?.strip_suffix(')')?;
    protein.starts_with("p.").then_some(protein)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_gene_and_the_protein_change_are_read_as_clinvar_writes_them() {
        let full = "NM_000540.3(RYR1):c.7354C>T (p.Arg2452Trp)";
        assert_eq!(bracketed_gene(full).as_deref(), Some("RYR1"));
        assert_eq!(trailing_protein(full), Some("p.Arg2452Trp"));
    }

    #[test]
    fn a_build_or_an_uncertain_position_in_brackets_is_not_a_gene() {
        assert_eq!(bracketed_gene("chr19(GRCh38):g.38500636C>T"), None);
        assert_eq!(bracketed_gene("NM_000540.3:c.(123+1_124-1)_(456+1_457-1)del"), None);
        assert_eq!(bracketed_gene("19-38500636-C-T"), None);
        assert_eq!(trailing_protein("19 38500636 C T"), None);
    }
}
