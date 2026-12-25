//! The disease a variant is classified for, and how it is passed on.
//!
//! ACMG/AMP classifies a variant for a condition, and ClinVar keeps a lab's class
//! per condition. So a case names one condition, each earlier record may name its
//! own, and two records for different conditions are never compared as an
//! upgrade or a downgrade.

use serde::{Deserialize, Serialize};

/// The longest condition name, in characters (ClinVar names can be long).
pub const MAX_CONDITION_CHARS: usize = 200;

/// How a condition is inherited. The criteria that depend on it (PM3, BS2, BP2,
/// the recessive rule of PS2, and population limits) read it from here.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(rename_all = "snake_case")]
pub enum Inheritance {
    AutosomalDominant,
    AutosomalRecessive,
    XLinked,
    Semidominant,
    Mitochondrial,
    /// Not known, or not stated.
    Unknown,
}

impl Inheritance {
    pub const ALL: [Inheritance; 6] = [
        Self::AutosomalDominant,
        Self::AutosomalRecessive,
        Self::XLinked,
        Self::Semidominant,
        Self::Mitochondrial,
        Self::Unknown,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Self::AutosomalDominant => "Autosomal dominant",
            Self::AutosomalRecessive => "Autosomal recessive",
            Self::XLinked => "X-linked",
            Self::Semidominant => "Semidominant",
            Self::Mitochondrial => "Mitochondrial",
            Self::Unknown => "Not known",
        }
    }

    /// The short form ClinGen uses in its gene-disease validity file.
    pub fn short(self) -> &'static str {
        match self {
            Self::AutosomalDominant => "AD",
            Self::AutosomalRecessive => "AR",
            Self::XLinked => "XL",
            Self::Semidominant => "SD",
            Self::Mitochondrial => "MT",
            Self::Unknown => "?",
        }
    }

    /// Read ClinGen's `MOI` column (`AD`, `AR`, `XL`, `SD`, `MT`). Anything else,
    /// including `UD` (undetermined), is `Unknown`: never a guess.
    pub fn from_clingen(moi: &str) -> Inheritance {
        match moi.trim().to_ascii_uppercase().as_str() {
            "AD" => Self::AutosomalDominant,
            "AR" => Self::AutosomalRecessive,
            "XL" | "XLR" | "XLD" => Self::XLinked,
            "SD" => Self::Semidominant,
            "MT" => Self::Mitochondrial,
            _ => Self::Unknown,
        }
    }
}

/// A condition: its name, its MONDO id when known, and its inheritance.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(deny_unknown_fields)]
pub struct Condition {
    pub name: String,
    /// For example `MONDO:0011450`. Two conditions with different ids differ.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional = nullable))]
    pub mondo: Option<String>,
    pub inheritance: Inheritance,
}

/// Is an earlier record about the case's condition?
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConditionMatch {
    Same,
    /// The two name different MONDO ids. The record is shown but never compared.
    Different,
    /// One side names no condition, or the names differ without ids to settle
    /// it (synonyms are common). The record is compared, and the screen asks
    /// the curator to check.
    Unknown,
}

/// Is `text` a MONDO identifier (`MONDO:` followed by seven digits)?
pub fn is_mondo_id(text: &str) -> bool {
    let text = text.trim();
    text.len() == 13
        && text.get(..6).is_some_and(|p| p.eq_ignore_ascii_case("MONDO:"))
        && text[6..].chars().all(|c| c.is_ascii_digit())
}

fn valid_mondo(c: &Condition) -> Option<&str> {
    match c.mondo.as_deref().map(str::trim) {
        Some(id) if is_mondo_id(id) => Some(id),
        _ => None,
    }
}

impl Condition {
    /// Compare the case's condition with a record's. Only valid MONDO ids can prove a
    /// difference; equal names (ignoring case and spaces) prove sameness.
    pub fn compare(case: Option<&Condition>, record: Option<&Condition>) -> ConditionMatch {
        let (Some(case), Some(record)) = (case, record) else { return ConditionMatch::Unknown };
        let mondo = valid_mondo;
        if let (Some(a), Some(b)) = (mondo(case), mondo(record)) {
            return if a.eq_ignore_ascii_case(b) { ConditionMatch::Same } else { ConditionMatch::Different };
        }
        let plain = |name: &str| name.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase();
        if plain(&case.name) == plain(&record.name) { ConditionMatch::Same } else { ConditionMatch::Unknown }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn condition(name: &str, mondo: Option<&str>) -> Condition {
        Condition { name: name.into(), mondo: mondo.map(str::to_string), inheritance: Inheritance::Unknown }
    }

    #[test]
    fn only_different_mondo_ids_make_two_conditions_different() {
        let cf = condition("Cystic fibrosis", Some("MONDO:0009061"));
        let cbavd = condition("Congenital bilateral absence of vas deferens", Some("MONDO:0010178"));
        assert_eq!(Condition::compare(Some(&cf), Some(&cbavd)), ConditionMatch::Different);
        assert_eq!(Condition::compare(Some(&cf), Some(&condition("CF", Some("mondo:0009061")))), ConditionMatch::Same);
    }

    #[test]
    fn every_inheritance_has_its_own_name_and_the_short_form_clingen_uses() {
        let shown = Inheritance::ALL.map(|i| (i.label(), i.short()));
        assert_eq!(
            shown,
            [
                ("Autosomal dominant", "AD"),
                ("Autosomal recessive", "AR"),
                ("X-linked", "XL"),
                ("Semidominant", "SD"),
                ("Mitochondrial", "MT"),
                ("Not known", "?"),
            ]
        );
    }

    #[test]
    fn a_damaged_mondo_id_proves_nothing() {
        let named = |mondo| condition("Cystic fibrosis", Some(mondo));
        let other = condition("Mucoviscidosis", Some("MONDO:0009061"));
        for damaged in ["MONDO:1", "ORPHA:0009061", "MONDO:000906x", ""] {
            assert_eq!(Condition::compare(Some(&named(damaged)), Some(&other)), ConditionMatch::Unknown, "{damaged:?}");
        }
        // The same name still settles it, whatever the ids say.
        assert_eq!(Condition::compare(Some(&named("MONDO:1")), Some(&named("MONDO:2"))), ConditionMatch::Same);
    }

    #[test]
    fn names_can_prove_sameness_but_not_difference() {
        let a = condition("Cystic  fibrosis", None);
        assert_eq!(Condition::compare(Some(&a), Some(&condition("cystic fibrosis", None))), ConditionMatch::Same);
        // A synonym is not proof of a different disease.
        assert_eq!(Condition::compare(Some(&a), Some(&condition("Mucoviscidosis", None))), ConditionMatch::Unknown);
        assert_eq!(Condition::compare(None, Some(&a)), ConditionMatch::Unknown);
        assert_eq!(Condition::compare(Some(&a), None), ConditionMatch::Unknown);
    }

    #[test]
    fn clingen_inheritance_codes_are_read_and_anything_else_is_unknown() {
        assert_eq!(Inheritance::from_clingen("AD"), Inheritance::AutosomalDominant);
        assert_eq!(Inheritance::from_clingen(" ar "), Inheritance::AutosomalRecessive);
        assert_eq!(Inheritance::from_clingen("XL"), Inheritance::XLinked);
        assert_eq!(Inheritance::from_clingen("SD"), Inheritance::Semidominant);
        assert_eq!(Inheritance::from_clingen("MT"), Inheritance::Mitochondrial);
        assert_eq!(Inheritance::from_clingen("UD"), Inheritance::Unknown);
        assert_eq!(Inheritance::from_clingen(""), Inheritance::Unknown);
        for inheritance in Inheritance::ALL {
            assert!(!inheritance.label().is_empty());
        }
    }
}
