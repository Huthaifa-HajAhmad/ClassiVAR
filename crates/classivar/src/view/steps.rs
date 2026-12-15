//! The five steps of every case, in order: Variant, Condition & gene, Evidence,
//! Criteria and Result. The step bar under the top bar and the page under it both
//! follow `Workbench::step`; nothing else decides which page shows.
//!
//! This file holds the plain rules (names, order, what makes a step done, the line
//! under its name). They are tested without a window; the drawing is in
//! `panels/step_bar.rs`.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Step {
    Variant,
    Condition,
    Evidence,
    Criteria,
    Result,
}

/// What the step list needs to know about the case, read once per draw.
#[derive(Default)]
pub(super) struct CaseFacts {
    /// The variant as checked by the Allele Registry (or as typed, before a check).
    pub variant: Option<String>,
    pub variant_checked: bool,
    pub condition: Option<String>,
    pub gene: Option<String>,
    /// The curator said whether the gene is linked to the condition (either way).
    pub gene_link_decided: bool,
    pub observations: usize,
    pub reports: usize,
    pub reviewed: usize,
    /// Reviewed criteria the curator deferred: still open.
    pub deferred: usize,
    pub total: usize,
    pub counted: usize,
    /// The lab whose report is being reconstructed, and how many criteria it has so far.
    pub reconstructing: Option<(String, usize)>,
    /// The class line: "Pathogenic · +12", "Class withheld" or "No class yet".
    pub class: String,
}

impl Step {
    pub(super) const ALL: [Step; 5] = [Step::Variant, Step::Condition, Step::Evidence, Step::Criteria, Step::Result];

    pub(super) fn number(self) -> usize {
        Self::ALL.iter().position(|step| *step == self).unwrap_or(0) + 1
    }

    pub(super) fn name(self) -> &'static str {
        match self {
            Step::Variant => "Variant",
            Step::Condition => "Condition & gene",
            Step::Evidence => "Evidence",
            Step::Criteria => "Criteria",
            Step::Result => "Result",
        }
    }

    /// A stable id for the step's button and the window tests.
    pub(super) fn id(self) -> &'static str {
        match self {
            Step::Variant => "variant",
            Step::Condition => "condition",
            Step::Evidence => "evidence",
            Step::Criteria => "criteria",
            Step::Result => "result",
        }
    }

    pub(super) fn next(self) -> Option<Step> {
        Self::ALL.get(self.number()).copied()
    }

    pub(super) fn previous(self) -> Option<Step> {
        self.number().checked_sub(2).map(|i| Self::ALL[i])
    }

    /// "Step 3 of 5 · Evidence": the small label over a page's title.
    pub(super) fn kicker(self) -> String {
        format!("Step {} of {} · {}", self.number(), Self::ALL.len(), self.name())
    }

    /// Whether the curator made the step's decision: a tick never stands for data alone.
    /// The result is never "done": it is read.
    pub(super) fn done(self, facts: &CaseFacts) -> bool {
        match self {
            Step::Variant => facts.variant_checked,
            Step::Condition => facts.condition.is_some() && facts.gene_link_decided,
            // Imported reports are only read; an observation is something the curator kept.
            Step::Evidence => facts.observations > 0,
            Step::Criteria => {
                facts.reconstructing.is_none()
                    && facts.total > 0
                    && facts.reviewed == facts.total
                    && facts.deferred == 0
            }
            Step::Result => false,
        }
    }

    /// The line under the step's name in the step list.
    pub(super) fn summary(self, facts: &CaseFacts) -> String {
        match self {
            Step::Variant => match (&facts.variant, facts.variant_checked) {
                (Some(variant), true) => variant.clone(),
                (Some(_), false) => "Not checked yet".into(),
                (None, _) => "Not entered".into(),
            },
            Step::Condition => match (&facts.condition, &facts.gene) {
                (Some(condition), Some(gene)) if facts.gene_link_decided => format!("{condition} · {gene}"),
                (Some(condition), Some(gene)) => format!("{condition} · {gene} link undecided"),
                (Some(condition), None) => condition.clone(),
                (None, _) => "Not chosen".into(),
            },
            Step::Evidence => match (facts.observations, facts.reports) {
                (0, 0) => "Nothing kept yet".into(),
                (kept, reports) => [plural(kept, "observation"), plural(reports, "lab report")]
                    .into_iter()
                    .flatten()
                    .collect::<Vec<_>>()
                    .join(" · "),
            },
            Step::Criteria => match &facts.reconstructing {
                Some((lab, entered)) => format!("{lab} · {entered} entered"),
                None if facts.deferred > 0 => format!(
                    "{} of {} reviewed, {} deferred · {} counted",
                    facts.reviewed, facts.total, facts.deferred, facts.counted
                ),
                None => format!("{} of {} reviewed · {} counted", facts.reviewed, facts.total, facts.counted),
            },
            Step::Result => facts.class.clone(),
        }
    }
}

/// "1 observation", "3 lab reports", or nothing for none.
fn plural(count: usize, word: &str) -> Option<String> {
    match count {
        0 => None,
        1 => Some(format!("1 {word}")),
        n => Some(format!("{n} {word}s")),
    }
}

#[cfg(test)]
mod tests {
    use super::{CaseFacts, Step};

    #[test]
    fn the_steps_run_in_one_order_with_a_next_and_a_previous() {
        assert_eq!(Step::Variant.number(), 1);
        assert_eq!(Step::Result.number(), 5);
        assert_eq!(Step::Variant.previous(), None);
        assert_eq!(Step::Variant.next(), Some(Step::Condition));
        assert_eq!(Step::Criteria.next(), Some(Step::Result));
        assert_eq!(Step::Result.next(), None);
        assert_eq!(Step::Evidence.previous(), Some(Step::Condition));
        assert_eq!(Step::Evidence.kicker(), "Step 3 of 5 · Evidence");
    }

    #[test]
    fn an_empty_case_has_no_step_done_and_says_what_is_missing() {
        let facts = CaseFacts { class: "No class yet".into(), total: 26, ..Default::default() };
        assert!(Step::ALL.iter().all(|step| !step.done(&facts)));
        assert_eq!(Step::Variant.summary(&facts), "Not entered");
        assert_eq!(Step::Condition.summary(&facts), "Not chosen");
        assert_eq!(Step::Evidence.summary(&facts), "Nothing kept yet");
        assert_eq!(Step::Criteria.summary(&facts), "0 of 26 reviewed · 0 counted");
        assert_eq!(Step::Result.summary(&facts), "No class yet");
    }

    #[test]
    fn a_typed_variant_is_not_done_until_the_registry_checked_it() {
        let typed = CaseFacts { variant: Some("19-38500636-C-T".into()), ..Default::default() };
        assert!(!Step::Variant.done(&typed));
        assert_eq!(Step::Variant.summary(&typed), "Not checked yet");
        let checked = CaseFacts { variant_checked: true, ..typed };
        assert!(Step::Variant.done(&checked));
        assert_eq!(Step::Variant.summary(&checked), "19-38500636-C-T");
    }

    #[test]
    fn the_published_ryr1_case_reads_as_a_finished_review() {
        let facts = CaseFacts {
            variant: Some("NM_000540.3:c.7354C>T".into()),
            variant_checked: true,
            condition: Some("RYR1-related myopathy".into()),
            gene: Some("RYR1".into()),
            gene_link_decided: true,
            observations: 1,
            reports: 2,
            reviewed: 26,
            deferred: 0,
            total: 26,
            counted: 5,
            reconstructing: None,
            class: "Pathogenic · +12".into(),
        };
        assert!(Step::ALL[..4].iter().all(|step| step.done(&facts)));
        assert_eq!(Step::Condition.summary(&facts), "RYR1-related myopathy · RYR1");
        assert_eq!(Step::Evidence.summary(&facts), "1 observation · 2 lab reports");
        assert_eq!(Step::Criteria.summary(&facts), "26 of 26 reviewed · 5 counted");
        assert_eq!(Step::Result.summary(&facts), "Pathogenic · +12");
    }

    #[test]
    fn a_tick_means_a_decision_not_only_data_on_the_page() {
        let named = CaseFacts {
            condition: Some("RYR1-related myopathy".into()),
            gene: Some("RYR1".into()),
            reports: 17,
            ..Default::default()
        };
        assert!(!Step::Condition.done(&named), "a condition with an undecided gene link is not done");
        assert_eq!(Step::Condition.summary(&named), "RYR1-related myopathy · RYR1 link undecided");
        assert!(!Step::Evidence.done(&named), "imported reports nobody read are not done");
        assert_eq!(Step::Evidence.summary(&named), "17 lab reports");
        let decided = CaseFacts { gene_link_decided: true, observations: 1, ..named };
        assert!(Step::Condition.done(&decided));
        assert_eq!(Step::Condition.summary(&decided), "RYR1-related myopathy · RYR1");
        assert!(Step::Evidence.done(&decided));
    }

    #[test]
    fn deferred_criteria_keep_the_criteria_step_open() {
        let facts = CaseFacts { reviewed: 26, deferred: 2, total: 26, counted: 3, ..Default::default() };
        assert!(!Step::Criteria.done(&facts), "a deferred criterion is still an open question");
        assert_eq!(Step::Criteria.summary(&facts), "26 of 26 reviewed, 2 deferred · 3 counted");
    }

    #[test]
    fn while_a_lab_report_is_reconstructed_the_criteria_step_names_the_lab() {
        let facts = CaseFacts {
            reviewed: 3,
            total: 26,
            counted: 1,
            reconstructing: Some(("Ambry Genetics".into(), 4)),
            ..Default::default()
        };
        assert_eq!(Step::Criteria.summary(&facts), "Ambry Genetics · 4 entered");
        assert!(!Step::Criteria.done(&facts), "a reconstruction is the lab's, not today's review");
    }
}
