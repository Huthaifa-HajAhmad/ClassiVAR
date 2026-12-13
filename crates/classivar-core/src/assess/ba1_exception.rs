//! BA1 on a variant from ClinGen's BA1 exception list, and the limits today's class respects.
//!
//! Ghosh 2018 and the ClinGen SVI list of July 2018: these variants are common (above
//! the BA1 frequency) but may still be pathogenic or uncertain, so BA1 must not be
//! applied to them. When BA1 counts for such a variant the class is withheld, so the
//! curator removes BA1 and scores the rest. The points are not changed. A lab's
//! earlier record is read as it was made, so the limit is for today's evidence only.

use crate::case::GeneDecision;
use crate::model::Strength;
use crate::rules::RuleSet;

use super::{Applied, AssessError, Assessment};

impl RuleSet {
    /// Is the variant with this Allele Registry id on the BA1 exception list? Matched by
    /// id, so a differently written variant still matches. An unchecked variant never does.
    pub fn on_ba1_exception_list(&self, allele_id: Option<&str>) -> bool {
        allele_id.is_some_and(|id| self.ba1_exceptions.iter().any(|row| row.allele_id.eq_ignore_ascii_case(id)))
    }

    /// Today's evidence, scored with today's limits applied. Use this for anything that
    /// shows a class for today's evidence: `assess` alone does not know the gene-link answer
    /// or the BA1 exception list, so it can give a class that should be withheld.
    pub fn assess_today(&self, applied: &[Applied], limits: TodayLimits) -> Result<Assessment, AssessError> {
        self.assess(applied).map(|assessment| limits.apply(assessment))
    }
}

impl Assessment {
    /// The same result for a variant on the BA1 exception list. If BA1 counts, the
    /// class and the "next class" hints are withheld.
    pub fn on_ba1_exception_list(mut self) -> Assessment {
        self.0.ba1_exception_listed = true;
        if self.ba1_excluded() {
            self.0.to_upgrade = None;
            self.0.to_downgrade = None;
            self.0.vus_tier = None;
        }
        self
    }

    /// True when BA1 counts for a variant on the exception list: the class is withheld.
    pub fn ba1_excluded(&self) -> bool {
        self.ba1_exception_listed
            && self.items.iter().any(|i| i.counted && i.code == "BA1" && i.strength == Strength::StandAlone)
    }
}

/// What today's class must respect beyond the evidence: the curator's answer on the
/// gene-disease link, and whether the checked variant is on the BA1 exception list.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TodayLimits {
    pub gene: GeneDecision,
    pub on_ba1_exception_list: bool,
}

impl Default for TodayLimits {
    /// No limit: the gene link taken as established, and a variant not on the list.
    fn default() -> Self {
        Self { gene: GeneDecision::Established, on_ba1_exception_list: false }
    }
}

impl TodayLimits {
    /// Apply both limits to today's assessment.
    pub fn apply(self, assessment: Assessment) -> Assessment {
        let assessment = if self.gene == GeneDecision::NotEstablished {
            assessment.in_gene_of_uncertain_significance()
        } else {
            assessment
        };
        if self.on_ba1_exception_list { assessment.on_ba1_exception_list() } else { assessment }
    }
}
