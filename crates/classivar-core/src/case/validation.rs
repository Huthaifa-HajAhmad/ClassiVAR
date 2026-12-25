//! Bound external fields before scoring a saved case.
use super::*;

/// Criterion codes and guide ids cannot be unbounded; `reason` keeps its engine limit.
pub(super) fn check_applied(
    applied: &crate::assess::Applied,
    capped: &impl Fn(String, &str, usize) -> Result<(), CaseError>,
) -> Result<(), CaseError> {
    capped("criterion code".to_string(), &applied.code, MAX_APPLIED_CODE_CHARS)?;
    if applied.code.trim().is_empty() {
        return Err(CaseError::BadField("criterion code cannot be empty".into()));
    }
    if let Some(situation) = &applied.situation {
        capped("guide answer".to_string(), situation, MAX_GUIDE_ID_CHARS)?;
    }
    if let Some(gene_level) = &applied.gene_level {
        capped("gene-level answer".to_string(), gene_level, MAX_GUIDE_ID_CHARS)?;
    }
    Ok(())
}

/// The rules a case names: short texts, never empty, and a well-formed fingerprint if there is one.
pub(super) fn check_rule_set(
    saved: &RuleSetRef,
    capped: &impl Fn(String, &str, usize) -> Result<(), CaseError>,
) -> Result<(), CaseError> {
    capped("The rule-set id".to_string(), &saved.id, MAX_RULE_REF_CHARS)?;
    capped("The rule-set version".to_string(), &saved.version, MAX_RULE_REF_CHARS)?;
    if saved.id.trim().is_empty() || saved.version.trim().is_empty() {
        return Err(CaseError::BadField("rule-set id and version cannot be empty".into()));
    }
    let hex = |text: &String| text.len() == 64 && text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
    if saved.sha256.as_ref().is_some_and(|text| !hex(text)) {
        return Err(CaseError::BadField("the rule fingerprint must be 64 lowercase hexadecimal characters".into()));
    }
    Ok(())
}

pub(super) fn check_mondo(mondo: Option<&str>, place: &str) -> Result<(), CaseError> {
    if mondo.is_some_and(|id| !crate::condition::is_mondo_id(id)) {
        return Err(CaseError::BadField(format!("{place} is not a valid MONDO id")));
    }
    Ok(())
}

/// The saved registry answer: short texts, few coding names and a real date.
pub(super) fn check_identity(identity: &VariantIdentity) -> Result<(), CaseError> {
    if let Some(field) = identity.too_long() {
        let place = format!("The variant identity's {field}");
        return Err(CaseError::TooLong { place, max: crate::variant::MAX_IDENTITY_CHARS });
    }
    if !crate::date::is_calendar_date(&identity.checked_on) {
        return Err(CaseError::BadField("the date the variant was checked must be a real YYYY-MM-DD date".into()));
    }
    if identity.too_many_coding() {
        return Err(CaseError::TooManyCodingNames(identity.coding.len()));
    }
    Ok(())
}

/// The text fields of one record are the sizes the app writes.
pub(super) fn check_record(
    record: &SavedRecord,
    capped: &impl Fn(String, &str, usize) -> Result<(), CaseError>,
) -> Result<(), CaseError> {
    let place = |what: &str| format!("The record '{}' {what}", record.label);
    capped(place("lab name"), &record.label, MAX_LAB_CHARS)?;
    if let Some(tier) = &record.reported_tier {
        capped(place("VUS tier name"), tier, MAX_TIER_CHARS)?;
    }
    if let Some(condition) = &record.condition {
        capped(place("condition"), &condition.name, MAX_CONDITION_CHARS)?;
        capped(place("condition id"), condition.mondo.as_deref().unwrap_or(""), MAX_STAMP_CHARS)?;
        check_mondo(condition.mondo.as_deref(), &place("condition id"))?;
    }
    if let Some(source) = &record.source {
        let texts = [
            Some(source.accession.as_str()),
            Some(source.review_status.as_str()),
            source.last_evaluated.as_deref(),
            source.stated_criteria.as_deref(),
            Some(source.imported_on.as_str()),
        ];
        for text in texts.into_iter().flatten() {
            capped(place("ClinVar source"), text, MAX_SOURCE_CHARS)?;
        }
        capped(place("ClinVar narrative"), &source.narrative, MAX_NARRATIVE_CHARS)?;
        if source.pubmed_ids.len() > MAX_PUBMED_IDS {
            return Err(CaseError::BadField(place(&format!("lists more than {MAX_PUBMED_IDS} PubMed IDs"))));
        }
        for pmid in &source.pubmed_ids {
            if !is_valid_pubmed_id(pmid) {
                return Err(CaseError::BadField(place("has an invalid ClinVar PubMed ID")));
            }
        }
        if source.accession.trim().is_empty() {
            return Err(CaseError::BadField(place("ClinVar accession cannot be empty")));
        }
        if !crate::date::is_calendar_date(&source.imported_on) {
            return Err(CaseError::BadField(place("ClinVar import date must be YYYY-MM-DD")));
        }
        if source.last_evaluated.as_deref().is_some_and(|date| !crate::date::is_calendar_date(date)) {
            return Err(CaseError::BadField(place("ClinVar evaluation date must be YYYY-MM-DD or absent")));
        }
    }
    Ok(())
}
