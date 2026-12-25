//! The gene sources' own words, read once into shared terms.
//!
//! Each source writes the inheritance and the strength of a gene-disease link in
//! its own way. Both screens use the readings below. Anything unclear stays
//! unknown; the curator can change it.

use classivar_core::{GeneDecision, Inheritance};
use serde::Serialize;

use crate::clingen::Curation;
use crate::g2p::G2pRecord;
use crate::panelapp::{Confidence, PanelEntry};

/// How well a source says the gene-disease link is supported.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum Support {
    High,
    Some,
    /// Little evidence, or evidence against the link.
    Low,
    /// Not rated, or a rating this program does not know.
    Unknown,
}

impl Support {
    /// ClinGen and G2P use the same words for most ratings, in different letter case.
    fn from_rating(rating: &str) -> Self {
        match rating.trim().to_ascii_lowercase().as_str() {
            "definitive" | "strong" => Self::High,
            "moderate" | "limited" => Self::Some,
            "disputed" | "refuted" | "no known disease relationship" => Self::Low,
            _ => Self::Unknown,
        }
    }
}

impl Curation {
    pub fn support(&self) -> Support {
        Support::from_rating(&self.classification)
    }

    /// A suggested answer on the gene-disease link. Definitive, Strong and Moderate
    /// suggest "established"; Limited, Disputed, Refuted and "No Known Disease
    /// Relationship" suggest "not established" (a gene of uncertain significance).
    /// The curator can change it; the screen says where it came from.
    pub fn suggested_decision(&self) -> GeneDecision {
        match self.classification.as_str() {
            "Definitive" | "Strong" | "Moderate" => GeneDecision::Established,
            "Limited" | "Disputed" | "Refuted" | "No Known Disease Relationship" => GeneDecision::NotEstablished,
            _ => GeneDecision::NotDecided,
        }
    }
}

impl G2pRecord {
    pub fn support(&self) -> Support {
        Support::from_rating(&self.confidence)
    }

    /// Reads the genotype, for example `monoallelic_autosomal` or `monoallelic_X_hem`.
    pub fn inheritance(&self) -> Inheritance {
        match self.genotype.trim().to_ascii_lowercase().as_str() {
            "monoallelic_autosomal" => Inheritance::AutosomalDominant,
            "biallelic_autosomal" => Inheritance::AutosomalRecessive,
            "mitochondrial" => Inheritance::Mitochondrial,
            g if g.contains("_x_") || g.ends_with("_x") => Inheritance::XLinked,
            _ => Inheritance::Unknown,
        }
    }
}

impl PanelEntry {
    pub fn support(&self) -> Support {
        match self.confidence {
            Confidence::Green => Support::High,
            Confidence::Amber => Support::Some,
            Confidence::Red => Support::Low,
            Confidence::NotRated => Support::Unknown,
        }
    }

    /// Reads the mode, for example "MONOALLELIC, autosomal or pseudoautosomal, NOT imprinted".
    pub fn inheritance(&self) -> Inheritance {
        let mode = self.mode_of_inheritance.trim().to_ascii_uppercase();
        if mode.starts_with("X-LINKED") {
            Inheritance::XLinked
        } else if mode.starts_with("MONOALLELIC") {
            Inheritance::AutosomalDominant
        } else if mode.starts_with("BIALLELIC") {
            Inheritance::AutosomalRecessive
        } else if mode.starts_with("MITOCHONDRIAL") {
            Inheritance::Mitochondrial
        } else {
            Inheritance::Unknown
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn curation(classification: &str) -> Curation {
        Curation {
            disease: "RYR1-related myopathy".into(),
            disease_id: "MONDO:0100150".into(),
            inheritance: "AR".into(),
            classification: classification.into(),
            report_url: String::new(),
            classified_on: "2024-01-01".into(),
            expert_panel: "Congenital Myopathies".into(),
        }
    }

    fn g2p(genotype: &str, confidence: &str) -> G2pRecord {
        G2pRecord {
            disease: "BRCA1-related cancer".into(),
            genotype: genotype.into(),
            confidence: confidence.into(),
            molecular_mechanism: String::new(),
            panels: Vec::new(),
            stable_id: String::new(),
        }
    }

    fn panel(mode: &str, confidence: Confidence) -> PanelEntry {
        PanelEntry {
            panel_id: 1,
            panel_name: "Congenital myopathy".into(),
            panel_version: "4.0".into(),
            confidence,
            mode_of_inheritance: mode.into(),
            phenotypes: Vec::new(),
        }
    }

    #[test]
    fn panelapp_wording_is_read_as_an_inheritance_and_anything_unclear_stays_unknown() {
        let cases = [
            ("MONOALLELIC, autosomal or pseudoautosomal, NOT imprinted", Inheritance::AutosomalDominant),
            ("BIALLELIC, autosomal or pseudoautosomal", Inheritance::AutosomalRecessive),
            ("X-LINKED: hemizygous mutation in males, biallelic mutations in females", Inheritance::XLinked),
            ("MITOCHONDRIAL", Inheritance::Mitochondrial),
            ("BOTH monoallelic and biallelic, autosomal or pseudoautosomal", Inheritance::Unknown),
            ("", Inheritance::Unknown),
        ];
        for (mode, expected) in cases {
            assert_eq!(panel(mode, Confidence::Green).inheritance(), expected, "{mode}");
        }
    }

    #[test]
    fn g2p_genotypes_are_read_as_an_inheritance_and_anything_unclear_stays_unknown() {
        let cases = [
            ("monoallelic_autosomal", Inheritance::AutosomalDominant),
            ("biallelic_autosomal", Inheritance::AutosomalRecessive),
            ("monoallelic_X_hem", Inheritance::XLinked),
            ("mitochondrial", Inheritance::Mitochondrial),
            ("monoallelic_PAR", Inheritance::Unknown),
            ("biallelic_PAR", Inheritance::Unknown),
        ];
        for (genotype, expected) in cases {
            assert_eq!(g2p(genotype, "strong").inheritance(), expected, "{genotype}");
        }
    }

    #[test]
    fn clingen_ratings_suggest_an_answer_and_unknown_ones_suggest_none() {
        let cases = [
            ("Definitive", GeneDecision::Established, Support::High),
            ("Moderate", GeneDecision::Established, Support::Some),
            ("Limited", GeneDecision::NotEstablished, Support::Some),
            ("Refuted", GeneDecision::NotEstablished, Support::Low),
            ("No Known Disease Relationship", GeneDecision::NotEstablished, Support::Low),
            ("Something new", GeneDecision::NotDecided, Support::Unknown),
        ];
        for (rating, decision, support) in cases {
            assert_eq!(curation(rating).suggested_decision(), decision, "{rating}");
            assert_eq!(curation(rating).support(), support, "{rating}");
        }
    }

    #[test]
    fn g2p_and_panelapp_ratings_share_the_same_four_levels() {
        assert_eq!(g2p("", "definitive").support(), Support::High);
        assert_eq!(g2p("", "limited").support(), Support::Some);
        assert_eq!(g2p("", "both RD and IF").support(), Support::Unknown);
        assert_eq!(panel("", Confidence::Green).support(), Support::High);
        assert_eq!(panel("", Confidence::Amber).support(), Support::Some);
        assert_eq!(panel("", Confidence::Red).support(), Support::Low);
        assert_eq!(panel("", Confidence::NotRated).support(), Support::Unknown);
    }
}
