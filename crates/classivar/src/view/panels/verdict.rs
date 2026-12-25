//! The verdict on a reported variant and the reasons behind it.

use super::*;
use classivar_core::Rescored;
use classivar_core::reevaluate::explain::{
    condition_caution, no_verdict_hint, reason_text, report_name, verdict_detail, verdict_title,
};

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
            let hint = no_verdict_hint(today, !self.records.is_empty());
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
