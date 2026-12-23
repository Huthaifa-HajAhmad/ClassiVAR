//! The evidence a curator applied, and how it is carried onto today's rules.

use classivar_core::carry::Change;

use super::*;

pub(super) fn to_applied(evidence: &Evidence) -> Vec<Applied> {
    evidence
        .iter()
        .map(|(code, choice)| Applied {
            code: code.clone(),
            strength: choice.strength,
            situation: choice.situation.clone(),
            gene_level: choice.gene_level.clone(),
            reason: choice.reason.clone(),
        })
        .collect()
}

/// Bring evidence onto today's rules with the shared `classivar_core::carry_forward`,
/// as the choices this screen edits.
pub(super) fn carry_forward(rules: &RuleSet, list: &[Applied]) -> (Vec<(String, Choice)>, Vec<Change>) {
    let (kept, changes) = classivar_core::carry_forward(rules, list);
    let choices = kept.into_iter().map(|item| {
        let Applied { code, strength, situation, gene_level, reason } = item;
        (code, Choice { strength, situation, gene_level, reason: reason.map(bounded_reason) })
    });
    (choices.collect(), changes)
}

/// What to tell the curator after a record's evidence was copied into today's
/// evidence, or `None` when nothing needs saying.
pub(super) fn copy_note(changes: &[Change]) -> Option<String> {
    let lowered: Vec<String> = changes
        .iter()
        .filter_map(|c| match c {
            Change::Lowered { code, to } => Some(format!("{code} to {}", to.label())),
            _ => None,
        })
        .collect();
    let left_out: Vec<String> = changes
        .iter()
        .filter_map(|c| match c {
            Change::Dropped(code) => Some(format!("{code} (criterion no longer exists)")),
            Change::NeedsGuide(code) => Some(format!("{code} needs the guide answered again")),
            Change::NeedsGeneLevel(code) => Some(format!("{code} needs its gene-level question answered")),
            Change::UnsupportedStrength { code, strength } => {
                Some(format!("{code} at {} (no stronger allowed strength)", strength.label()))
            }
            _ => None,
        })
        .collect();
    let guided: Vec<&str> = changes
        .iter()
        .filter_map(|c| match c {
            Change::GuideRebuilt(code) => Some(code.as_str()),
            _ => None,
        })
        .collect();
    let mut notes = Vec::new();
    if !lowered.is_empty() {
        notes.push(format!("Lowered to today's limit: {}.", lowered.join(", ")));
    }
    if !left_out.is_empty() {
        notes.push(format!("Not carried over: {}.", left_out.join(", ")));
    }
    if !guided.is_empty() {
        notes.push(format!(
            "Check the strength of {}: click its strength button to answer the guide again.",
            guided.join(", ")
        ));
    }
    (!notes.is_empty()).then(|| notes.join(" "))
}

impl Workbench {
    /// Each earlier report's date, and how its condition matches the case's.
    fn report_dates(&self) -> Vec<(classivar_core::ReportDate, classivar_core::ConditionMatch)> {
        self.records
            .iter()
            .map(|r| (r.year, Condition::compare(self.variant.condition.as_ref(), r.condition.as_ref())))
            .collect()
    }

    /// Every earlier report that may be compared with today: any report not for another condition.
    pub(super) fn comparable_reports(&self) -> Vec<usize> {
        self.report_dates()
            .iter()
            .enumerate()
            .filter(|(_, (_, condition))| *condition != classivar_core::ConditionMatch::Different)
            .map(|(i, _)| i)
            .collect()
    }

    /// The report compared with today: the curator's choice, or the one the dates name as latest.
    pub(super) fn selected_latest(&self) -> Option<usize> {
        classivar_core::comparison_index(&self.report_dates(), self.latest_choice)
    }

    /// Copy the selected report's evidence into today's evidence, to adjust from there.
    pub(super) fn start_from_latest(&mut self) {
        let latest = self.selected_latest().map(|i| &self.records[i].evidence);
        let Some(evidence) = latest else { return };
        let (today, changes) = carry_forward(self.rules, &to_applied(evidence));
        self.preview = false;
        self.today.clear();
        for (code, choice) in today {
            self.count_today(code, choice);
        }
        if let Some(note) = copy_note(&changes) {
            self.file_status = Some(Status::attention(note));
        }
    }
}

#[cfg(test)]
mod tests {
    // Explicit imports on purpose: `use super::*` would also bring in GPUI's own
    // `#[test]` macro (through `gpui_kit::*`), which replaces Rust's.
    use classivar_core::{Applied, RuleSet, Strength};

    use classivar_core::carry::open_notes;

    use super::{Change, carry_forward, copy_note};

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    #[test]
    fn a_kept_guide_answer_is_no_change_and_a_rebuilt_one_asks_to_be_checked() {
        let situation = rules().criterion("PVS1").unwrap().situation_for(Strength::Supporting).unwrap().to_string();
        let (_, kept) = carry_forward(
            rules(),
            &[Applied::guided("PVS1", Strength::Supporting, situation).with_gene_level("established")],
        );
        assert!(kept.is_empty(), "{kept:?}");
        assert_eq!(copy_note(&kept), None, "nothing to re-answer when the saved answer still fits");
        let (_, rebuilt) =
            carry_forward(rules(), &[Applied::new("PVS1", Strength::Supporting).with_gene_level("established")]);
        assert_eq!(rebuilt, vec![Change::GuideRebuilt("PVS1".into())]);
        assert!(copy_note(&rebuilt).unwrap().contains("Check the strength of PVS1"));
    }
    #[test]
    fn an_unknown_criterion_is_dropped_and_said() {
        let (today, changes) = carry_forward(rules(), &[Applied::new("ZZ9", Strength::Strong)]);
        assert!(today.is_empty());
        assert_eq!(changes, vec![Change::Dropped("ZZ9".into())]);
        assert!(open_notes(&changes)[0].contains("ZZ9"));
        assert!(copy_note(&changes).unwrap().contains("Not carried over: ZZ9"));
    }

    #[test]
    fn a_2015_pm2_moderate_is_copied_at_supporting_and_said() {
        // ClinGen SVI PM2 v1.0 (2020) lowered PM2 to Supporting; a 2015-era record's
        // Moderate must not count at Moderate in today's evidence.
        let (today, changes) = carry_forward(rules(), &[Applied::new("PM2", Strength::Moderate)]);
        assert_eq!(today[0].1.strength, Strength::Supporting);
        assert_eq!(changes, vec![Change::Lowered { code: "PM2".into(), to: Strength::Supporting }]);
        assert!(copy_note(&changes).unwrap().contains("PM2 to Supporting"));
    }

    #[test]
    fn copying_a_record_says_what_it_lowered_left_out_and_asks_to_check() {
        let situation = rules().criterion("PVS1").unwrap().situation_for(Strength::Supporting).unwrap().to_string();
        let (_, changes) = carry_forward(
            rules(),
            &[
                Applied::new("PP3", Strength::VeryStrong),
                Applied::new("PVS1", Strength::VeryStrong).with_gene_level("established"),
                Applied::guided("PVS1x", Strength::Supporting, situation.clone()),
                Applied::new("PVS1", Strength::Supporting).with_gene_level("established"),
            ],
        );
        let note = copy_note(&changes).unwrap();
        assert!(note.contains("Lowered to today's limit: PP3 to Strong."), "{note}");
        assert!(
            note.contains("Not carried over: PVS1 needs the guide answered again, PVS1x (criterion no longer exists)."),
            "{note}"
        );
        assert!(note.contains("Check the strength of PVS1"), "{note}");
        assert_eq!(copy_note(&[]), None);
    }

    #[test]
    fn a_pvs1_saved_before_the_gene_level_question_is_set_aside_and_said() {
        // Rules 0.14 ask Abou Tayoun's Table 1 first. A PVS1 saved without that answer
        // keeps no strength today: the answer is never assumed.
        let old = Applied::guided("PVS1", Strength::VeryStrong, "nmd");
        let (today, changes) = carry_forward(rules(), &[old]);
        assert!(today.is_empty());
        assert_eq!(changes, vec![Change::NeedsGeneLevel("PVS1".into())]);
        assert!(open_notes(&changes)[0].contains("gene-level question"));
        assert!(copy_note(&changes).unwrap().contains("PVS1 needs its gene-level question answered"));
        // With the answer, the lowered strength is kept.
        let lowered = Applied::guided("PVS1", Strength::Strong, "nmd").with_gene_level("lower_one");
        let (today, changes) = carry_forward(rules(), &[lowered]);
        assert_eq!((today[0].1.strength, today[0].1.gene_level.as_deref()), (Strength::Strong, Some("lower_one")));
        assert!(changes.is_empty(), "{changes:?}");
    }
}
