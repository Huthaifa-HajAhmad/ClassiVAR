//! Turning ClinVar submissions into earlier records, and a ClinGen validity
//! rating into a suggested answer on the gene-disease link. Plain functions,
//! tested here; the screen only calls them.

use std::collections::HashSet;

use classivar_core::{Condition, GeneDecision, MAX_CONDITION_CHARS, MAX_LAB_CHARS, MAX_SOURCE_CHARS, RecordSource};
use classivar_sources::clinvar::{ClinVarSubmission, ClinVarVariation};

use super::{Evidence, Record};

/// What an import adds, and what it leaves out and why.
pub(super) struct ImportPlan {
    pub(super) records: Vec<Record>,
    /// Submissions whose class is not one of the five ("not provided", "risk factor" …).
    pub(super) unclassified: usize,
    /// Submissions already in the case (same SCV accession).
    pub(super) already_there: usize,
    /// Classified submissions left out because the case holds at most `room` more records.
    pub(super) no_room: usize,
    /// True when any imported submission field was shortened or omitted to fit the case format.
    pub(super) shortened: bool,
}

/// The records to add from a ClinVar variation. With more classified submissions
/// than `room`, the most recently evaluated are kept. The records come out oldest
/// first, as on the timeline. Their criteria are empty: ClinVar rarely lists them,
/// and the curator enters what the lab used (the lab's own words are kept in the source).
pub(super) fn import_plan(
    variation: &ClinVarVariation,
    existing: &HashSet<String>,
    room: usize,
    today: &str,
) -> ImportPlan {
    let classified: Vec<&ClinVarSubmission> = variation.submissions.iter().filter(|s| s.class.is_some()).collect();
    let mut fresh: Vec<&ClinVarSubmission> =
        classified.iter().copied().filter(|s| !existing.contains(&s.accession)).collect();
    // Newest evaluation first, so a cut keeps the most recent; unknown dates last.
    // Parse and normalize first: malformed source strings are not chronology.
    fresh.sort_by(|a, b| {
        let (a_date, b_date) = (
            classivar_core::ReportDate::from_evaluation(a.last_evaluated.as_deref()),
            classivar_core::ReportDate::from_evaluation(b.last_evaluated.as_deref()),
        );
        match (a_date.known_year().is_some(), b_date.known_year().is_some()) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => b_date.cmp(&a_date),
        }
    });
    let no_room = fresh.len().saturating_sub(room);
    fresh.truncate(room);
    let mut records: Vec<Record> = fresh.iter().map(|s| record_of(s, today)).collect();
    let shortened = fresh.iter().zip(&records).any(|(sub, rec)| is_record_shortened(sub, rec));
    records.sort_by_key(|r| r.year);
    ImportPlan {
        records,
        unclassified: variation.submissions.len() - classified.len(),
        already_there: classified.len() - classified.iter().filter(|s| !existing.contains(&s.accession)).count(),
        no_room,
        shortened,
    }
}

fn is_record_shortened(sub: &ClinVarSubmission, rec: &Record) -> bool {
    let cond_cut = rec.condition.as_ref().map(|c| c.name.as_str()) != sub.condition.as_ref().map(|c| c.name.as_str());
    let invalid_date =
        sub.last_evaluated.as_deref().is_some_and(|d| !d.trim().is_empty() && rec.year.known_year().is_none());
    let Some(source) = &rec.source else { return rec.label != sub.submitter || cond_cut || invalid_date };
    rec.label != sub.submitter
        || cond_cut
        || invalid_date
        || source.accession != sub.accession
        || source.review_status != sub.review_status
        || source.stated_criteria.as_deref() != sub.stated_criteria.as_deref()
        || source.narrative != sub.narrative
        || source.pubmed_ids.len() != sub.pubmed_ids.len()
}

fn record_of(submission: &ClinVarSubmission, today: &str) -> Record {
    let year = classivar_core::ReportDate::from_evaluation(submission.last_evaluated.as_deref());
    Record {
        // A name longer than a saved case accepts is cut and ends in "…", so it reads as cut.
        label: if submission.submitter.chars().count() > MAX_LAB_CHARS {
            submission.submitter.chars().take(MAX_LAB_CHARS - 1).collect::<String>().trim_end().to_string() + "…"
        } else {
            submission.submitter.clone()
        },
        year,
        class: submission.class,
        tier: None,
        evidence: Evidence::new(),
        condition: submission
            .condition
            .clone()
            .map(|c| Condition { name: c.name.chars().take(MAX_CONDITION_CHARS).collect(), ..c }),
        source: Some(RecordSource {
            accession: submission.accession.chars().take(MAX_SOURCE_CHARS).collect(),
            review_status: submission.review_status.chars().take(MAX_SOURCE_CHARS).collect(),
            last_evaluated: submission.last_evaluated.clone(),
            stated_criteria: submission.stated_criteria.as_deref().map(whole_codes_within_limit),
            narrative: submission.narrative.clone(),
            pubmed_ids: submission.pubmed_ids.clone(),
            imported_on: today.to_string(),
        }),
    }
}

/// The lab's list of codes, cut after a whole code and ended with "…" when it is
/// longer than a saved case accepts. Half a code would misstate the lab's words.
fn whole_codes_within_limit(list: &str) -> String {
    if list.chars().count() <= MAX_SOURCE_CHARS {
        return list.to_string();
    }
    let room = MAX_SOURCE_CHARS - ", …".chars().count();
    let mut kept = String::new();
    for code in list.split(", ") {
        let longer = if kept.is_empty() { code.to_string() } else { format!("{kept}, {code}") };
        if longer.chars().count() > room {
            break;
        }
        kept = longer;
    }
    if kept.is_empty() { "…".to_string() } else { format!("{kept}, …") }
}

/// One sentence about an import, for the status banner.
pub(super) fn import_summary(plan: &ImportPlan, accession: &str) -> String {
    let mut parts = vec![format!("Imported {} records from ClinVar {accession}.", plan.records.len())];
    if plan.already_there > 0 {
        parts.push(format!("{} were already in the case.", plan.already_there));
    }
    if plan.unclassified > 0 {
        parts.push(format!(
            "{} had no class from the five (for example \"not provided\" or \"risk factor\") and were left out.",
            plan.unclassified
        ));
    }
    if plan.no_room > 0 {
        parts.push(format!("{} older ones did not fit: a case holds at most 30 records.", plan.no_room));
    }
    if plan.shortened {
        parts
            .push("Some fields were shortened to fit a saved case; check ClinVar for the full submission.".to_string());
    }
    parts.push("ClinVar rarely lists the criteria a lab used: enter them for each record.".to_string());
    parts.join(" ")
}

/// A suggested answer on the gene-disease link from a ClinGen rating. Definitive,
/// Strong and Moderate suggest "established"; Limited, Disputed, Refuted and "No
/// Known Disease Relationship" suggest "not established" (a gene of uncertain
/// significance). The curator can change it; the screen says where it came from.
pub(super) fn decision_for_validity(classification: &str) -> GeneDecision {
    match classification {
        "Definitive" | "Strong" | "Moderate" => GeneDecision::Established,
        "Limited" | "Disputed" | "Refuted" | "No Known Disease Relationship" => GeneDecision::NotEstablished,
        _ => GeneDecision::NotDecided,
    }
}

#[cfg(test)]
mod tests {
    use classivar_core::{Class, Condition, Inheritance};

    use super::*;

    fn submission(accession: &str, class: Option<Class>, evaluated: Option<&str>) -> ClinVarSubmission {
        ClinVarSubmission {
            accession: accession.into(),
            submitter: format!("Lab {accession}"),
            last_evaluated: evaluated.map(str::to_string),
            classification: class.map_or("not provided", Class::label).into(),
            class,
            review_status: "criteria provided, single submitter".into(),
            condition: Some(Condition { name: "HBOC".into(), mondo: None, inheritance: Inheritance::Unknown }),
            stated_criteria: Some("PS4, PVS1".into()),
            narrative: String::new(),
            pubmed_ids: Vec::new(),
        }
    }

    fn variation(submissions: Vec<ClinVarSubmission>) -> ClinVarVariation {
        ClinVarVariation { accession: "VCV000017677".into(), name: "test".into(), submissions }
    }

    #[test]
    fn classified_submissions_become_records_oldest_first_with_their_source() {
        let v = variation(vec![
            submission("SCV2", Some(Class::Pathogenic), Some("2022-11-23")),
            submission("SCV1", Some(Class::LikelyPathogenic), Some("2015-02-11")),
            submission("SCV3", None, None),
        ]);
        let plan = import_plan(&v, &HashSet::new(), 30, "2026-11-21");
        let years: Vec<u16> = plan.records.iter().filter_map(|r| r.year.known_year()).collect();
        assert_eq!(years, [2015, 2022]);
        assert_eq!(plan.unclassified, 1);
        let first = &plan.records[0];
        assert_eq!(first.class, Some(Class::LikelyPathogenic));
        assert!(first.evidence.is_empty(), "criteria are never invented from ClinVar");
        let source = first.source.as_ref().unwrap();
        assert_eq!((source.accession.as_str(), source.stated_criteria.as_deref()), ("SCV1", Some("PS4, PVS1")));
        assert_eq!(first.condition.as_ref().unwrap().name, "HBOC");
    }

    #[test]
    fn a_second_import_skips_what_is_there_and_a_full_case_keeps_the_newest() {
        let v = variation(vec![
            submission("SCV1", Some(Class::Vus), Some("2015-01-01")),
            submission("SCV2", Some(Class::Vus), Some("2020-01-01")),
            submission("SCV3", Some(Class::Vus), Some("2024-01-01")),
        ]);
        let existing: HashSet<String> = ["SCV3".to_string()].into();
        let plan = import_plan(&v, &existing, 1, "2026-11-21");
        assert_eq!(plan.already_there, 1);
        assert_eq!(plan.no_room, 1);
        assert_eq!(plan.records.len(), 1);
        assert_eq!(plan.records[0].year.known_year(), Some(2020), "the newest one that fits");
        let summary = import_summary(&plan, "VCV000017677");
        assert!(summary.contains("1 were already") && summary.contains("did not fit"), "{summary}");
        assert!(summary.contains("enter them for each record"), "{summary}");
    }

    #[test]
    fn an_undated_submission_keeps_an_unknown_date_and_a_long_lab_name_is_cut() {
        let mut long = submission("SCV9", Some(Class::Benign), None);
        long.submitter = "L".repeat(200);
        let plan = import_plan(&variation(vec![long]), &HashSet::new(), 30, "2026-11-21");
        assert_eq!(plan.records[0].year.known_year(), None);
        assert_eq!(plan.records[0].label.chars().count(), MAX_LAB_CHARS);
        assert!(plan.records[0].label.ends_with('…'), "a cut name says it was cut");
    }

    #[test]
    fn long_lab_text_is_cut_to_what_a_saved_case_accepts() {
        let mut long = submission("SCV9", Some(Class::Pathogenic), Some("2020-01-01"));
        long.stated_criteria = Some(vec!["PS4_moderate"; 40].join(", "));
        long.condition.as_mut().unwrap().name = "C".repeat(MAX_CONDITION_CHARS + 50);
        let plan = import_plan(&variation(vec![long]), &HashSet::new(), 30, "2026-11-21");
        let record = &plan.records[0];
        let stated = record.source.as_ref().unwrap().stated_criteria.as_deref().unwrap();
        assert!(stated.chars().count() <= MAX_SOURCE_CHARS, "{stated}");
        assert!(stated.ends_with("PS4_moderate, …"), "a cut list says it was cut, at a whole code: {stated}");
        assert_eq!(record.condition.as_ref().unwrap().name.chars().count(), MAX_CONDITION_CHARS);
        assert!(plan.shortened, "truncated submission must flag shortened");
        assert!(
            import_summary(&plan, "VCV000017677").contains("shortened"),
            "summary must warn when fields were shortened"
        );
        let short = submission("SCV1", Some(Class::Vus), None);
        let kept = import_plan(&variation(vec![short]), &HashSet::new(), 30, "2026-11-21");
        assert_eq!(kept.records[0].source.as_ref().unwrap().stated_criteria.as_deref(), Some("PS4, PVS1"));
        assert!(!kept.shortened);
        assert!(!import_summary(&kept, "VCV000017677").contains("shortened"));
    }

    #[test]
    fn a_malformed_evaluation_date_does_not_take_the_only_room() {
        let v = variation(vec![
            submission("SCV1", Some(Class::Vus), Some("2024-01-01")),
            submission("SCV2", Some(Class::Vus), Some("9999-99-99")),
        ]);
        let plan = import_plan(&v, &HashSet::new(), 1, "2026-11-21");
        assert_eq!(plan.records[0].year.known_year(), Some(2024), "an invalid date cannot outrank a valid one");
        assert_eq!(plan.records[0].source.as_ref().unwrap().accession, "SCV1");
    }

    #[test]
    fn clingen_ratings_suggest_an_answer_and_unknown_ones_suggest_none() {
        assert_eq!(decision_for_validity("Definitive"), GeneDecision::Established);
        assert_eq!(decision_for_validity("Moderate"), GeneDecision::Established);
        assert_eq!(decision_for_validity("Limited"), GeneDecision::NotEstablished);
        assert_eq!(decision_for_validity("Refuted"), GeneDecision::NotEstablished);
        assert_eq!(decision_for_validity("Something new"), GeneDecision::NotDecided);
    }

    #[test]
    fn imported_narrative_and_pubmed_ids_are_bounded_and_kept_separate_from_scored_criteria() {
        let xml = include_str!("../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
        let ids: String = (1..=30).map(|id| format!(r#"<Citation><ID Source="PubMed">{id}</ID></Citation>"#)).collect();
        let expanded =
            xml.replace("<Comment>The p.Gln1756", &format!("{ids}<Comment>{}The p.Gln1756", "word ".repeat(600)));
        let data = classivar_sources::clinvar::parse_variation(&expanded).unwrap().unwrap();
        let plan = import_plan(&data, &HashSet::new(), 30, "2026-11-21");
        let record = plan.records.iter().find(|r| r.source.as_ref().unwrap().accession == "SCV000271320").unwrap();
        assert!(record.evidence.is_empty(), "ClinVar text/codes never populate scored evidence");
        let source = record.source.as_ref().unwrap();
        assert!(source.narrative.chars().count() <= classivar_core::case::MAX_NARRATIVE_CHARS);
        assert!(source.narrative.ends_with('…'), "overlong narrative shows visible truncation");
        assert_eq!(source.pubmed_ids.len(), classivar_core::case::MAX_PUBMED_IDS);
        assert!(source.pubmed_ids.iter().all(|id| classivar_core::case::is_valid_pubmed_id(id)));
    }

    #[test]
    fn brca1_fixture_import_survives_save_and_reopen_without_scoring_mentions() {
        use classivar_core::{CASE_FORMAT, CaseFile, RuleSet, SavedRecord};

        const VCV17677: &str = include_str!("../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
        let rules = RuleSet::builtin().unwrap();
        let parsed = classivar_sources::clinvar::parse_variation(VCV17677).unwrap().unwrap();
        let plan = import_plan(&parsed, &HashSet::new(), 30, "2026-11-21");
        assert_eq!(plan.records.len(), 3, "GeneReviews 'not provided' submission is left out");
        assert_eq!(plan.unclassified, 1);

        let saved_records: Vec<SavedRecord> = plan
            .records
            .iter()
            .map(|r| SavedRecord {
                label: r.label.clone(),
                year: r.year,
                class: r.class,
                reported_tier: r.tier.clone(),
                condition: r.condition.clone(),
                source: r.source.clone(),
                criteria: Vec::new(),
            })
            .collect();
        let case = CaseFile {
            format: CASE_FORMAT,
            app_version: "1.0.0".into(),
            saved_on: "2026-11-21".into(),
            rule_set: rules.reference(),
            variant: "NM_007294.4:c.5266dup".into(),
            gene: "BRCA1".into(),
            gene_decision: GeneDecision::Established,
            today: Vec::new(),
            records: saved_records,
            comparison_record: None,
            identity: None,
            condition: None,
            review: Default::default(),
        };
        let reopened = CaseFile::from_json(&case.to_json(), rules).unwrap();
        assert_eq!(reopened, case);
        assert!(reopened.today.is_empty(), "code mentions never become scored today decisions");
        assert!(rules.assess(&reopened.today).unwrap().class().is_none());

        let lmm =
            reopened.records.iter().find(|r| r.source.as_ref().is_some_and(|s| s.accession == "SCV000271320")).unwrap();
        assert!(lmm.criteria.is_empty());
        let lmm_source = lmm.source.as_ref().unwrap();
        assert_eq!(lmm_source.stated_criteria.as_deref(), Some("PS4, PVS1"));
        assert_eq!(lmm_source.pubmed_ids, ["22185575", "9042909"]);
        assert!(lmm_source.narrative.contains("founder variant in the Ashkenazi Jewish population"));

        let igm =
            reopened.records.iter().find(|r| r.source.as_ref().is_some_and(|s| s.accession == "SCV007449512")).unwrap();
        assert_eq!(igm.source.as_ref().unwrap().pubmed_ids.len(), 7);
    }
}
