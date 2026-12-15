//! What the variant box accepts, shown on the Variant page before a variant is checked.
//! Every example is the same published variant (RYR1 NM_000540.3:c.7354C>T, ClinGen
//! allele CA024770, ClinVar variation 65979) written in each form, so the list teaches
//! the forms without inventing a case.

use super::*;

/// One accepted form: its name and the RYR1 variant written in it.
pub(super) const FORMATS: [(&str, &str); 6] = [
    ("HGVS on a transcript", "NM_000540.3:c.7354C>T"),
    ("Position, as in a VCF row, with its build", "19-38500636-C-T"),
    ("NCBI SPDI", "NC_000019.10:38500635:C:T"),
    ("dbSNP", "rs118192124"),
    ("ClinVar variation", "VCV000065979"),
    ("ClinGen allele", "CA024770"),
];

impl Workbench {
    /// The forms the box accepts, as a quiet two-column list. Drawn only while no
    /// variant has been checked; the checked variant's card takes its place.
    pub(super) fn variant_formats(&self, cx: &mut Context<Self>) -> Div {
        let mut list = crate::look::sunken(cx)
            .debug_selector(|| "variant-formats".into())
            .flex()
            .flex_col()
            .gap_2()
            .child(crate::look::eyebrow("What you can enter", cx));
        for (name, example) in FORMATS {
            list = list.child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_baseline()
                    .gap_x_4()
                    .child(div().w(px(240.)).child(crate::look::caption(cx).child(name)))
                    .child(crate::look::code(example, cx)),
            );
        }
        list
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::variant::{Notation, parse};

    use super::FORMATS;

    #[test]
    fn every_example_is_read_by_the_variant_parser_as_its_own_form() {
        let read = |i: usize| parse(FORMATS[i].1).expect("the example is accepted");
        assert!(matches!(read(0), Notation::Hgvs { .. }));
        assert!(matches!(read(1), Notation::Position { position: 38_500_636, .. }));
        assert!(matches!(read(2), Notation::Spdi { position: 38_500_635, .. }));
        assert!(matches!(read(3), Notation::DbSnp(118_192_124)));
        assert!(matches!(read(4), Notation::ClinVar(65_979)));
        assert!(matches!(read(5), Notation::ClinGenAllele(_)));
    }
}
