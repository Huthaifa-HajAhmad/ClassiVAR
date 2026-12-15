//! The verdict on a reported variant and the reasons behind it.

use super::*;
use classivar_core::{ConditionMatch, Rescored, RuleSet};

impl Workbench {
    pub(super) fn verdict_card(
        &self,
        re: Option<&Reevaluation>,
        incomplete: &[String],
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let (border, muted) = (cx.theme().border, cx.theme().muted_foreground);
        let card = crate::look::card(cx).flex().flex_col().gap_2().p_4();
        let warn = |text: String| notice(text, warning_fill(), warning_ink());
        let Some(re) = re else {
            return self.unfinished_card(card, incomplete, cx);
        };
        let today = match &re.today {
            Ok(today) => today,
            Err(error) => {
                return card
                    .child(warn(format!("Today's evidence cannot be scored: {error}. Remove that criterion.")))
                    .into_any_element();
            }
        };
        if re.verdict == Some(Verdict::DifferentCondition) {
            let text = "Every record classified the variant for a different condition than this case, so none is compared. Check the case's condition, or add a record for it.";
            return card.child(warn(text.to_string())).into_any_element();
        }
        if re.latest_index.is_none() && self.comparable_reports().len() > 1 {
            return card
                .child(warn(
                    "Choose a comparison report in the case form. The dates do not establish which came last.".into(),
                ))
                .into_any_element();
        }
        let compared = re.latest_index.map(|i| &re.records[i]);
        let (Some(verdict), Some(compared), Some(today_class)) = (re.verdict, compared, today.class()) else {
            let hint = self.no_verdict_hint(today);
            return card.child(crate::look::body().text_color(muted).child(hint)).into_any_element();
        };

        let (symbol, title) = verdict_title(verdict);
        let detail = verdict_detail(verdict, compared, today, today_class);
        card.child(
            div()
                .flex()
                .flex_wrap()
                .items_center()
                .gap_4()
                .child(crate::look::heading().child(format!("{symbol}  {title}")))
                .child(class_badge(today_class, self.rules, "Today: ", border, cx.theme().is_dark())),
        )
        .child(crate::look::body().child(detail))
        .children(condition_caution(compared).map(warn))
        .children(self.reported_tier_note(compared))
        .child(
            crate::look::caption(cx)
                .child("This is a candidate for you to review, not a decision. Check each change below."),
        )
        .into_any_element()
    }

    /// The card shown while a record has no class yet: it names them and offers to edit the first.
    fn unfinished_card(&self, card: Div, incomplete: &[String], cx: &mut Context<Self>) -> AnyElement {
        card.child(notice(
            format!("Choose the class each record reported to get a verdict. Missing for: {}.", incomplete.join(", ")),
            warning_fill(),
            warning_ink(),
        ))
        .when_some(self.records.iter().position(|r| r.class.is_none()), |card, index| {
            card.child(super::focus::tagged(
                "edit-incomplete-report".into(),
                crate::look::secondary_button("edit-incomplete-report", "Edit unfinished report", cx).small().on_click(
                    cx.listener(move |this, _, window, cx| {
                        this.go_to(Step::Evidence);
                        this.show_record(index, window, cx);
                        this.read_report(index);
                        cx.notify();
                    }),
                ),
            ))
        })
        .into_any_element()
    }

    /// Why there is no verdict even though every record has a class.
    fn no_verdict_hint(&self, today: &Assessment) -> &'static str {
        if self.records.is_empty() {
            "Add the earlier records, then apply your own evidence to get a verdict."
        } else if today.ba1_excluded() {
            "BA1 is applied to a variant on ClinGen's BA1 exception list, so there is no class to compare. Remove BA1."
        } else if !today.conflicts.is_empty() {
            "Your evidence contradicts itself, so there is no class to compare. Remove one of the pair."
        } else if today.both_sides_met {
            "Your evidence meets a pathogenic rule and a benign rule at the same time. It needs expert judgment, so there is no class to compare."
        } else if !today.combination_overuse.is_empty() {
            "Two of your criteria together exceed a published combined limit. Lower or remove one of them; there is no class to compare."
        } else {
            "Apply your evidence, or start from the compared report's evidence, to get a verdict."
        }
    }

    /// What the VUS sub-tier the compared report named means, with its source.
    fn reported_tier_note(&self, compared: &Rescored) -> Option<Div> {
        let tier =
            compared.reported_tier.as_deref().and_then(|name| self.rules.vus_tiers.iter().find(|t| t.name == name))?;
        let citation = self.rules.source(&tier.source).map_or(tier.source.as_str(), |s| s.citation.as_str());
        let ranges_note = if tiers_are_ranged(self.rules) {
            "The loaded rule file gives official point ranges to the tiers."
        } else {
            "ClassiVAR cannot say which tier today's evidence falls in: official point ranges for the tiers are not published yet."
        };
        Some(crate::look::body().child(format!("{} means: {} ({citation}) {ranges_note}", tier.name, tier.description)))
    }

    pub(super) fn reasons_list(&self, re: &Reevaluation, cx: &mut Context<Self>) -> AnyElement {
        let muted = cx.theme().muted_foreground;
        let mut list = crate::look::body().flex().flex_col().gap_1();
        if re.reasons.is_empty() {
            return list
                .child(crate::look::body().text_color(muted).child("No differences from the compared report."))
                .into_any_element();
        }
        let there = re.latest_index.map_or_else(|| "the compared report".to_string(), |i| report_name(&re.records[i]));
        for reason in &re.reasons {
            let text = reason_text(reason, &there, self.rules);
            list = list.child(div().flex().gap_2().child("•").child(div().flex_1().min_w_0().child(text)));
        }
        list.into_any_element()
    }
}

/// The compared report as the card names it: its label and its date.
fn report_name(report: &Rescored) -> String {
    format!("{}, {}", report.label, report.year)
}

/// One difference, worded as recorded here (today) and there (the compared report).
/// It never says why the two differ: the lab may have used criteria that are not listed.
fn reason_text(reason: &Reason, there: &str, rules: &RuleSet) -> String {
    let citation_of = |id: &str| rules.source(id).map_or(id.to_string(), |s| s.citation.clone());
    match reason {
        Reason::Added { code, strength } => format!("{code} · Today {} · No entry for {there} in the reconstruction.", strength.label()),
        Reason::Removed { code } => format!("{code} · Entered for {there} · Not applied today."),
        Reason::StrengthChanged { code, from, to } => {
            format!("{code} · Today {} · {there} reconstruction {}.", to.label(), from.label())
        }
        Reason::RuleChanged { code, from, to, source } => format!(
            "{code} · {there} reconstruction {} · Current rule {} · {}",
            from.label(),
            to.label(),
            citation_of(source)
        ),
        Reason::RuleSetChanged { from, to } => {
            format!("{there} was made with rules {} v{}. Here the rules are {} v{}.", from.id, from.version, to.id, to.version)
        }
        Reason::TierChanged { from, to } => format!("{there} named {from}. Here the evidence falls in {to}."),
        Reason::GeneLinkNotEstablished => "You marked the gene-disease link as not established, so today's pathogenic class is shown as VUS (Richards 2015: variants in a gene of uncertain significance are classified as uncertain).".to_string(),
    }
}

/// The note for a compared report whose condition is not confirmed as the case's.
/// Such a report is still compared, so the curator must check it.
fn condition_caution(report: &Rescored) -> Option<String> {
    (report.condition == ConditionMatch::Unknown)
        .then(|| format!("The disease match for {} is not confirmed.", report_name(report)))
}

/// The symbol and the headline of a verdict.
fn verdict_title(verdict: Verdict) -> (&'static str, &'static str) {
    match verdict {
        Verdict::Holds => ("=", "Same class as the compared report"),
        Verdict::UpgradeCandidate => ("↑", "Higher class today"),
        Verdict::DowngradeCandidate => ("↓", "Lower class today"),
        Verdict::FrameworkDiffers => ("≠", "Different class, same criteria as recorded"),
        Verdict::RecordInconsistent => ("?", "Reconstruction differs from the reported class"),
        Verdict::DifferentCondition => ("≠", "The records are for other conditions"),
    }
}

/// The sentence under the headline: what the compared report recorded and what today's evidence gives.
fn verdict_detail(verdict: Verdict, compared: &Rescored, today: &Assessment, today_class: Class) -> String {
    let summary = format!(
        "{} reported {}{}.",
        report_name(compared),
        compared.reported_class.label(),
        compared.reported_tier.as_deref().map(|t| format!(" ({t})")).unwrap_or_default()
    );
    match verdict {
        Verdict::Holds => {
            format!("{summary} Today's evidence gives {} points: {}.", today.total_points, today_class.label())
        }
        Verdict::UpgradeCandidate | Verdict::DowngradeCandidate => format!(
            "{summary} Today's evidence gives {} points: {}. The cause of the difference is unknown.",
            today.total_points,
            today_class.label()
        ),
        Verdict::FrameworkDiffers => format!(
            "{summary} The criteria recorded for both are the same, but today's evidence scores {} ({} points). ClassiVAR cannot tell why the classes differ.",
            today_class.label(),
            today.total_points
        ),
        Verdict::DifferentCondition => {
            format!("{summary} Records for other conditions are shown but not compared.")
        }
        Verdict::RecordInconsistent => {
            let own = compared.assessment.as_ref().ok();
            format!(
                "{summary} The reconstruction gives {} by points and {} by the 2015 table. The report may be incomplete.",
                own.map_or("?", |a| a.points_class.label()),
                own.and_then(|a| a.classic_class).map_or("not defined", Class::label),
            )
        }
    }
}

#[cfg(test)]
mod tests {
    // Explicit imports on purpose: `use super::*` would bring in GPUI's `test` macro (see `ui_tests/case.rs`).
    use super::{
        Class, ConditionMatch, Reason, Rescored, RuleSet, Verdict, condition_caution, reason_text, verdict_detail,
    };
    use classivar_core::{Counting, ReportDate, Strength};

    fn rules() -> &'static RuleSet {
        RuleSet::builtin().expect("the built-in rules are valid")
    }

    fn compared(condition: ConditionMatch) -> Rescored {
        let assessment = rules().assess_as(&[], Counting::AsRecorded).expect("no criteria is valid");
        Rescored {
            label: "Lab A".into(),
            year: ReportDate::year(2019),
            reported_class: Class::LikelyPathogenic,
            reported_tier: None,
            condition,
            assessment: Ok(assessment),
        }
    }

    #[test]
    fn differences_are_worded_as_recorded_here_and_there() {
        let there = "Lab A, 2019";
        let added = Reason::Added { code: "PM5".into(), strength: Strength::Moderate };
        assert_eq!(
            reason_text(&added, there, rules()),
            "PM5 · Today Moderate · No entry for Lab A, 2019 in the reconstruction."
        );
        let removed = Reason::Removed { code: "PS3".into() };
        assert_eq!(reason_text(&removed, there, rules()), "PS3 · Entered for Lab A, 2019 · Not applied today.");
        let changed =
            Reason::StrengthChanged { code: "PP3".into(), from: Strength::Supporting, to: Strength::Moderate };
        assert_eq!(
            reason_text(&changed, there, rules()),
            "PP3 · Today Moderate · Lab A, 2019 reconstruction Supporting."
        );
    }

    #[test]
    fn a_class_difference_with_the_same_criteria_names_no_cause() {
        let report = compared(ConditionMatch::Same);
        let today = report.assessment.clone().expect("scored");
        let detail = verdict_detail(Verdict::FrameworkDiffers, &report, &today, Class::Pathogenic);
        assert!(detail.contains("ClassiVAR cannot tell why the classes differ"), "{detail}");
        assert!(!detail.contains("new evidence"), "{detail}");
    }

    #[test]
    fn only_an_unconfirmed_condition_gets_a_caution() {
        assert!(condition_caution(&compared(ConditionMatch::Unknown)).is_some_and(|t| t.contains("not confirmed")));
        assert_eq!(condition_caution(&compared(ConditionMatch::Same)), None);
    }
}
