use super::editor::origin_label;
use super::*;

impl Workbench {
    pub(super) fn finding_details(&self, item: &Observation, cx: &App) -> Div {
        let origin = origin_label(item.origin);
        let status = if item.verified { format!("{origin} · Independently verified") } else { origin.to_owned() };
        let mut details = div()
            .flex()
            .flex_col()
            .gap_1()
            .pt_3()
            .border_t_1()
            .border_color(cx.theme().border)
            .child(crate::look::eyebrow(status, cx));
        if let Some(i) = item.report {
            let record = &self.records[i];
            details = details.child(reading(format!("{} · {}", record.label, record.year)));
        }
        if !item.source.is_empty() {
            details = details.child(reading(item.source.clone()).font_weight(FontWeight::SEMIBOLD));
        }
        let finding = if item.finding.is_empty() { "Observation pending".into() } else { item.finding.clone() };
        details
            .child(reading(finding))
            .when(!item.reason.is_empty(), |d| d.child(reading(format!("My reasoning · {}", item.reason))))
    }

    pub(in crate::view::panels) fn interpretation_summary(&self, cx: &mut Context<Self>) -> Div {
        let mut body = page_part("Sources and reasoning", cx);
        for item in &self.review.observations {
            let mut entry = self.finding_details(item, cx);
            let decisions = item
                .codes
                .iter()
                .map(|code| {
                    let strength = self.today.get(code).map_or("Not counted", |choice| choice.strength.label());
                    format!("{code} · {strength}")
                })
                .collect::<Vec<_>>();
            if !decisions.is_empty() {
                entry = entry.child(reading(decisions.join("    ")));
            }
            body = body.child(entry);
        }
        let unlinked = self
            .today
            .keys()
            .filter(|code| !self.review.observations.iter().any(|item| item.codes.contains(*code)))
            .cloned()
            .collect::<Vec<_>>();
        if !unlinked.is_empty() {
            body = body.child(reading(format!("No linked observation · {}", unlinked.join(", "))));
        }
        body.child(self.investigate_button(cx))
    }
}
