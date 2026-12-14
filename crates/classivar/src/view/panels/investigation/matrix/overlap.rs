//! Condition-aware cross-lab overlap analysis for two selected reports.

use std::collections::{BTreeMap, BTreeSet};

use classivar_core::case::{Observation, is_valid_pubmed_id};
use classivar_core::{Condition, ConditionMatch, RuleSet};

use super::super::Record;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum PublicationStatus {
    NotImported,
    NoneListed,
    Listed(usize),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct CitationGroups {
    pub(super) shared: Vec<String>,
    pub(super) only_left: Vec<String>,
    pub(super) only_right: Vec<String>,
    pub(super) left_status: PublicationStatus,
    pub(super) right_status: PublicationStatus,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct ReportedMentions {
    pub(super) common_codes: BTreeSet<String>,
    pub(super) common_labels: Vec<String>,
    pub(super) only_left: Vec<String>,
    pub(super) only_right: Vec<String>,
}

impl ReportedMentions {
    pub(super) fn is_common(&self, code: &str) -> bool {
        self.common_codes.contains(code)
    }

    pub(super) fn has_any(&self) -> bool {
        !self.common_labels.is_empty() || !self.only_left.is_empty() || !self.only_right.is_empty()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct ExactSourceOverlap {
    pub(super) lines: Vec<String>,
    pub(super) left_observations: usize,
    pub(super) right_observations: usize,
}

impl ExactSourceOverlap {
    pub(super) fn empty_message(&self) -> &'static str {
        if self.left_observations > 0 && self.right_observations > 0 {
            "No exact overlap across linked observations or report text"
        } else {
            "No exact source overlap recorded yet"
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct CrossLabOverlap {
    pub(super) condition: ConditionMatch,
    pub(super) condition_line: String,
    pub(super) citations: CitationGroups,
    pub(super) mentions: ReportedMentions,
    pub(super) sources: ExactSourceOverlap,
}

impl CrossLabOverlap {
    /// Compute cross-lab overlap for two selected reports, returning `None` when conditions differ.
    pub(super) fn between(
        left: &Record,
        right: &Record,
        observations: &[Observation],
        left_index: usize,
        right_index: usize,
        rules: &RuleSet,
    ) -> Option<Self> {
        let condition = Condition::compare(left.condition.as_ref(), right.condition.as_ref());
        if condition == ConditionMatch::Different {
            return None;
        }
        let condition_line = match condition {
            ConditionMatch::Same => format!("Same condition · {}", condition_summary(left.condition.as_ref())),
            ConditionMatch::Unknown => format!(
                "Check condition match · {} vs {}",
                condition_summary(left.condition.as_ref()),
                condition_summary(right.condition.as_ref())
            ),
            ConditionMatch::Different => unreachable!(),
        };
        let titles = (format!("{} · {}", left.label, left.year), format!("{} · {}", right.label, right.year));
        Some(Self {
            condition,
            condition_line,
            citations: citation_groups(left, right),
            mentions: reported_mentions(left, right, rules),
            sources: exact_source_overlap(left, right, titles, observations, left_index, right_index),
        })
    }
}

pub(super) fn publication_status_text(title: &str, status: PublicationStatus) -> String {
    match status {
        PublicationStatus::NotImported => format!("{title} · No publication list (not imported)"),
        PublicationStatus::NoneListed => format!("{title} · No publications listed"),
        PublicationStatus::Listed(n) => format!("{title} · {n} listed"),
    }
}

impl CitationGroups {
    pub(super) fn shared_heading(&self) -> String {
        let missing = !matches!(self.left_status, PublicationStatus::Listed(_))
            || !matches!(self.right_status, PublicationStatus::Listed(_));
        if !self.shared.is_empty() {
            format!("Listed by both · {}", self.shared.len())
        } else if missing {
            "Listed by both · Unknown (publication list missing)".into()
        } else {
            "Listed by both · None".into()
        }
    }

    pub(super) fn missing_note(title: &str, status: PublicationStatus) -> Option<String> {
        (!matches!(status, PublicationStatus::Listed(_))).then(|| publication_status_text(title, status))
    }
}

fn condition_summary(condition: Option<&Condition>) -> String {
    let Some(c) = condition else { return "Condition unknown".to_owned() };
    match c.mondo.as_deref().map(str::trim).filter(|id| !id.is_empty()) {
        Some(id) => format!("{} ({id})", c.name),
        None => c.name.clone(),
    }
}

fn dedup_pmids(record: &Record) -> (PublicationStatus, Vec<String>) {
    let Some(source) = &record.source else { return (PublicationStatus::NotImported, Vec::new()) };
    let (mut ids, mut seen) = (Vec::new(), BTreeSet::new());
    for trimmed in source.pubmed_ids.iter().map(|raw| raw.trim()) {
        if is_valid_pubmed_id(trimmed) && seen.insert(trimmed.to_owned()) {
            ids.push(trimmed.to_owned());
        }
    }
    let status = if ids.is_empty() { PublicationStatus::NoneListed } else { PublicationStatus::Listed(ids.len()) };
    (status, ids)
}

fn citation_groups(left: &Record, right: &Record) -> CitationGroups {
    let (left_status, left_ids) = dedup_pmids(left);
    let (right_status, right_ids) = dedup_pmids(right);
    let only_right: Vec<String> = right_ids.iter().filter(|id| !left_ids.contains(id)).cloned().collect();
    let (shared, only_left) = left_ids.into_iter().partition(|id| right_ids.contains(id));
    CitationGroups { shared, only_left, only_right, left_status, right_status }
}

pub(super) fn parse_mentions(record: &Record) -> BTreeMap<String, Vec<String>> {
    let mut map: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let Some(text) = record.source.as_ref().and_then(|s| s.stated_criteria.as_deref()) else {
        return map;
    };
    for token in text.split(',').map(str::trim).filter(|t| !t.is_empty() && *t != "…") {
        let code = token.split('_').next().unwrap_or_default().to_ascii_uppercase();
        if !code.is_empty() {
            let entry = map.entry(code).or_default();
            if !entry.iter().any(|existing| existing == token) {
                entry.push(token.to_owned());
            }
        }
    }
    map
}

fn reported_mentions(left: &Record, right: &Record, rules: &RuleSet) -> ReportedMentions {
    let (mut left_map, mut right_map) = (parse_mentions(left), parse_mentions(right));
    let mut ordered: Vec<String> = rules
        .criteria
        .iter()
        .map(|c| &c.code)
        .filter(|c| left_map.contains_key(*c) || right_map.contains_key(*c))
        .cloned()
        .collect();
    for code in left_map.keys().chain(right_map.keys()) {
        if !ordered.contains(code) {
            ordered.push(code.clone());
        }
    }
    let (mut common_codes, mut common_labels, mut only_left, mut only_right) =
        (BTreeSet::new(), Vec::new(), Vec::new(), Vec::new());
    for code in ordered {
        match (left_map.remove(&code), right_map.remove(&code)) {
            (Some(l), Some(r)) => {
                let (lt, rt) = (l.join(", "), r.join(", "));
                common_labels.push(if lt == rt { lt } else { format!("{code} ({lt} vs {rt})") });
                common_codes.insert(code);
            }
            (Some(tokens), None) => only_left.push(tokens.join(", ")),
            (None, Some(tokens)) => only_right.push(tokens.join(", ")),
            (None, None) => {}
        }
    }
    ReportedMentions { common_codes, common_labels, only_left, only_right }
}

fn exact_nonempty_pair(left: Option<&str>, right: Option<&str>) -> Option<String> {
    let a = left.map(str::trim).filter(|s| !s.is_empty())?;
    let b = right.map(str::trim).filter(|s| !s.is_empty())?;
    (a == b).then(|| a.to_owned())
}

fn format_codes(codes: &BTreeSet<String>) -> String {
    if codes.is_empty() {
        String::new()
    } else {
        format!(" ({})", codes.iter().cloned().collect::<Vec<_>>().join(", "))
    }
}

fn push_field_overlap(
    lines: &mut Vec<String>,
    prefix: &str,
    left: &[&Observation],
    right: &[&Observation],
    field: fn(&Observation) -> &str,
) {
    let collect = |items: &[&Observation]| {
        let mut by_value: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        for item in items {
            let value = field(item).trim();
            if !value.is_empty() {
                by_value.entry(value.to_owned()).or_default().extend(item.codes.iter().cloned());
            }
        }
        by_value
    };
    let (left_map, mut right_map) = (collect(left), collect(right));
    for (value, mut codes) in left_map {
        if let Some(right_codes) = right_map.remove(&value) {
            codes.extend(right_codes);
            lines.push(format!("{prefix} · {value}{}", format_codes(&codes)));
        }
    }
}

fn push_cross_link(lines: &mut Vec<String>, items: &[&Observation], side_title: &str, other: &Record) {
    let Some(accession) = other.source.as_ref().map(|s| s.accession.trim()).filter(|s| !s.is_empty()) else {
        return;
    };
    let mut codes = BTreeSet::new();
    let mut matched = false;
    for item in items.iter().filter(|item| item.source.trim() == accession) {
        matched = true;
        codes.extend(item.codes.iter().cloned());
    }
    if matched {
        lines.push(format!("Observation on {side_title} cites {accession}{}", format_codes(&codes)));
    }
}

fn exact_source_overlap(
    left: &Record,
    right: &Record,
    (left_title, right_title): (String, String),
    observations: &[Observation],
    left_index: usize,
    right_index: usize,
) -> ExactSourceOverlap {
    let same_accession = exact_nonempty_pair(
        left.source.as_ref().map(|s| s.accession.as_str()),
        right.source.as_ref().map(|s| s.accession.as_str()),
    );
    let same_narrative = exact_nonempty_pair(
        left.source.as_ref().map(|s| s.narrative.as_str()),
        right.source.as_ref().map(|s| s.narrative.as_str()),
    );
    let left_obs: Vec<&Observation> = observations.iter().filter(|o| o.report == Some(left_index)).collect();
    let right_obs: Vec<&Observation> = observations.iter().filter(|o| o.report == Some(right_index)).collect();
    let mut lines = Vec::new();
    if let Some(acc) = &same_accession {
        lines.push(format!("Same ClinVar accession · {acc}"));
    }
    if let Some(text) = &same_narrative {
        lines.push(format!("Identical submitter text · {text}"));
    }
    if same_accession.is_none() {
        push_cross_link(&mut lines, &left_obs, &left_title, right);
        push_cross_link(&mut lines, &right_obs, &right_title, left);
    }
    push_field_overlap(&mut lines, "Shared observation source", &left_obs, &right_obs, |o| &o.source);
    push_field_overlap(&mut lines, "Shared observation text", &left_obs, &right_obs, |o| &o.finding);
    ExactSourceOverlap { lines, left_observations: left_obs.len(), right_observations: right_obs.len() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::view::Evidence;
    use classivar_core::{Class, Inheritance, RecordSource, ReportDate};

    fn blank_record(label: &str, condition: Option<Condition>, source: Option<RecordSource>) -> Record {
        Record {
            label: label.into(),
            year: ReportDate::year(2024),
            class: Some(Class::Pathogenic),
            tier: None,
            evidence: Evidence::new(),
            condition,
            source,
        }
    }

    fn source_with(
        accession: &str,
        stated_criteria: Option<&str>,
        narrative: &str,
        pubmed_ids: &[&str],
    ) -> RecordSource {
        RecordSource {
            accession: accession.into(),
            review_status: "criteria provided, single submitter".into(),
            last_evaluated: Some("2024-01-15".into()),
            stated_criteria: stated_criteria.map(str::to_string),
            narrative: narrative.into(),
            pubmed_ids: pubmed_ids.iter().map(|s| (*s).to_string()).collect(),
            imported_on: "2026-11-21".into(),
        }
    }

    fn condition(name: &str, mondo: Option<&str>) -> Condition {
        Condition { name: name.into(), mondo: mondo.map(str::to_string), inheritance: Inheritance::Unknown }
    }

    #[test]
    fn different_conditions_withhold_cross_lab_overlap() {
        let rules = RuleSet::builtin().unwrap();
        let left = blank_record(
            "Lab A",
            Some(condition("Malignant hyperthermia", Some("MONDO:0007783"))),
            Some(source_with("SCV1", Some("PS4"), "Same text", &["22185575"])),
        );
        let right = blank_record(
            "Lab B",
            Some(condition("RYR1-related myopathy", Some("MONDO:0100150"))),
            Some(source_with("SCV2", Some("PS4"), "Same text", &["22185575"])),
        );
        assert!(CrossLabOverlap::between(&left, &right, &[], 0, 1, rules).is_none());
    }

    #[test]
    fn unknown_and_matching_conditions_preserve_condition_status() {
        let rules = RuleSet::builtin().unwrap();
        let a = blank_record("Lab A", Some(condition("HBOC", Some("MONDO:0015356"))), None);
        let b = blank_record("Lab B", Some(condition("Hereditary cancer", Some("MONDO:0015356"))), None);
        let c = blank_record("Lab C", Some(condition("Hereditary breast ovarian cancer", None)), None);

        let same = CrossLabOverlap::between(&a, &b, &[], 0, 1, rules).unwrap();
        assert_eq!(same.condition, ConditionMatch::Same);

        let unknown = CrossLabOverlap::between(&a, &c, &[], 0, 2, rules).unwrap();
        assert_eq!(unknown.condition, ConditionMatch::Unknown);
    }

    #[test]
    fn shared_and_separate_pmids_are_deduplicated_and_grouped() {
        let rules = RuleSet::builtin().unwrap();
        let xml = include_str!("../../../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
        let parsed = classivar_sources::clinvar::parse_variation(xml).unwrap().unwrap();
        let mut records =
            crate::view::clinvar_records::import_plan(&parsed, &Default::default(), 30, "2026-11-21").records;
        let lmm_idx = records.iter().position(|r| r.source.as_ref().unwrap().accession == "SCV000271320").unwrap();
        let igm_idx = records.iter().position(|r| r.source.as_ref().unwrap().accession == "SCV007449512").unwrap();
        records[lmm_idx].source.as_mut().unwrap().pubmed_ids.push(" 22185575 ".into());

        let overlap = CrossLabOverlap::between(&records[lmm_idx], &records[igm_idx], &[], lmm_idx, igm_idx, rules)
            .expect("Unknown condition match still allows overlap comparison");
        assert_eq!(overlap.citations.left_status, PublicationStatus::Listed(2));
        assert_eq!(overlap.citations.right_status, PublicationStatus::Listed(7));
        assert_eq!(overlap.citations.shared, vec!["22185575", "9042909"]);
        assert!(overlap.citations.only_left.is_empty());
        assert_eq!(overlap.citations.only_right, vec!["18431737", "20104584", "14729053", "23867111", "22430266"]);
    }

    #[test]
    fn missing_and_empty_publication_lists_are_reported_explicitly() {
        let rules = RuleSet::builtin().unwrap();
        let manual = blank_record("Manual", None, None);
        let empty_src = blank_record("Innsbruck", None, Some(source_with("SCV000212010", None, "Study", &[])));
        let with_pmids = blank_record("LMM", None, Some(source_with("SCV000271320", None, "", &["22185575"])));

        let manual_vs_pmids = CrossLabOverlap::between(&manual, &with_pmids, &[], 0, 1, rules).unwrap();
        assert_eq!(manual_vs_pmids.citations.left_status, PublicationStatus::NotImported);
        assert_eq!(manual_vs_pmids.citations.right_status, PublicationStatus::Listed(1));
        assert!(manual_vs_pmids.citations.shared.is_empty());
        assert_eq!(manual_vs_pmids.citations.only_right, vec!["22185575"]);

        let empty_vs_pmids = CrossLabOverlap::between(&empty_src, &with_pmids, &[], 0, 1, rules).unwrap();
        assert_eq!(empty_vs_pmids.citations.left_status, PublicationStatus::NoneListed);
        assert_eq!(empty_vs_pmids.citations.right_status, PublicationStatus::Listed(1));
        assert!(empty_vs_pmids.citations.shared.is_empty());
        assert_eq!(empty_vs_pmids.citations.only_right, vec!["22185575"]);
    }

    #[test]
    fn common_and_differing_reported_code_mentions_keep_strength_wording() {
        let rules = RuleSet::builtin().unwrap();
        let left = blank_record("LMM", None, Some(source_with("SCV1", Some("PS4, PVS1, …"), "", &[])));
        let right = blank_record("IGM", None, Some(source_with("SCV2", Some("PVS1_Strong, PS3, PS4"), "", &[])));

        let overlap = CrossLabOverlap::between(&left, &right, &[], 0, 1, rules).unwrap();
        assert_eq!(overlap.mentions.common_labels, vec!["PVS1 (PVS1 vs PVS1_Strong)", "PS4"]);
        assert!(overlap.mentions.only_left.is_empty());
        assert_eq!(overlap.mentions.only_right, vec!["PS3"]);
        assert!(overlap.mentions.is_common("PVS1"));
        assert!(!overlap.mentions.is_common("PS3"));
    }

    #[test]
    fn exact_observation_and_source_overlap_requires_exact_nonempty_matches() {
        let rules = RuleSet::builtin().unwrap();
        let left = blank_record("Lab A", None, Some(source_with("SCV1", None, "  Shared comment  ", &[])));
        let right = blank_record("Lab B", None, Some(source_with("SCV2", None, "Shared comment", &[])));

        let observations = vec![
            Observation {
                source: " PMID 9042909 ".into(),
                finding: "Ashkenazi cohort".into(),
                codes: ["PS4".into()].into_iter().collect(),
                report: Some(0),
                ..Default::default()
            },
            Observation {
                source: "PMID 9042909".into(),
                finding: "Founder variant in AJ".into(),
                codes: ["PS4".into(), "PM2".into()].into_iter().collect(),
                report: Some(1),
                ..Default::default()
            },
            Observation { source: "".into(), finding: "".into(), report: Some(0), ..Default::default() },
            Observation { source: "SCV1".into(), finding: "".into(), report: Some(1), ..Default::default() },
            Observation {
                source: "My note".into(),
                finding: "Ashkenazi cohort".into(),
                report: None,
                ..Default::default()
            },
        ];

        let overlap = CrossLabOverlap::between(&left, &right, &observations, 0, 1, rules).unwrap();
        assert_eq!(
            overlap.sources.lines,
            vec![
                "Identical submitter text · Shared comment",
                "Observation on Lab B · 2024 cites SCV1",
                "Shared observation source · PMID 9042909 (PM2, PS4)",
            ]
        );
        assert_eq!(overlap.sources.left_observations, 2);
        assert_eq!(overlap.sources.right_observations, 2);
    }
}
