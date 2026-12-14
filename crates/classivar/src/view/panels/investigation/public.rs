//! Public annotations are shown for the checked allele, never the case text or patient details.
use super::*;
use crate::view::investigation::Provider;
use classivar_core::variant::Substitution;
use classivar_sources::Finding;

impl Workbench {
    pub(super) fn public_sources(&self, cx: &mut Context<Self>) -> Div {
        let Some(allele) = self.checked_substitution(cx) else {
            let label = if self.variant_identity_is_current(cx) {
                "Public annotations need a single-base change on GRCh38"
            } else {
                "Check a variant to look up public evidence"
            };
            return div().flex().items_center().flex_wrap().gap_2().child(reading(label)).child(
                Button::new("public-variant")
                    .small()
                    .outline()
                    .label("Case details")
                    .accessibility_label("Open case details for public evidence")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.toggle_case_details();
                        cx.notify();
                    })),
            );
        };
        let mut panel =
            page_part("Public evidence", cx).child(crate::look::figure(14., cx).child(format!("GRCh38 · {allele}")));
        let mut actions = div().flex().flex_wrap().gap_2();
        let mut results = div().flex().flex_col().gap_2();
        for provider in Provider::ALL {
            let state = self.investigation.searches.get(&provider).filter(|s| s.allele == allele).map(|s| &s.results);
            actions = actions.child(self.provider_button(provider, state, cx));
            if let Some(reply) = state {
                results = results.child(self.provider_results(provider, allele, reply, cx));
            }
        }
        panel = panel.child(actions).child(results);
        panel
    }

    fn provider_button(&self, provider: Provider, state: Option<&Lookup<Vec<Finding>>>, cx: &mut Context<Self>) -> Div {
        let id = provider.id();
        let action = match state {
            Some(Lookup::Loading) => "Checking",
            Some(Lookup::Done(_)) => "Refresh",
            Some(Lookup::Failed(_)) => "Retry",
            _ => "Check",
        };
        let button = Button::new(SharedString::from(format!("fetch-{id}")))
            .small()
            .outline()
            .label(format!("{action} {}", provider.label()))
            .disabled(matches!(state, Some(Lookup::Loading)))
            .on_click(cx.listener(move |this, _, _, cx| {
                this.lookup_public(provider, cx);
            }));
        tagged(format!("fetch-{id}"), button)
    }

    fn provider_results(
        &self,
        provider: Provider,
        allele: Substitution,
        state: &Lookup<Vec<Finding>>,
        cx: &mut Context<Self>,
    ) -> Div {
        let id = provider.id();
        let mut panel = div().flex().flex_col().items_start().gap_2();
        match state {
            Lookup::Failed(message) => panel.child(tagged(
                format!("{id}-failed"),
                notice(format!("{} lookup failed · {message}", provider.label()), warning_fill(), warning_ink()),
            )),
            Lookup::Done(data) => {
                if data.value.is_empty() {
                    return panel.child(tagged(
                        format!("{id}-empty"),
                        reading(format!("{} · No matching annotations returned", provider.label())),
                    ));
                }
                for (i, finding) in data.value.iter().enumerate() {
                    let dataset = finding.source.strip_suffix(" (Ensembl VEP)").unwrap_or(&finding.source);
                    let source = format!("{} · {dataset} · GRCh38 {allele} · {}", data.source, data.fetched_on);
                    panel = panel.child(self.public_row(format!("{id}-{i}"), source, finding, cx));
                }
                panel
            }
            _ => panel,
        }
    }

    fn public_row(&self, id: String, source: String, finding: &Finding, cx: &mut Context<Self>) -> Div {
        let mut row = crate::look::card(cx)
            .w_full()
            .flex()
            .flex_col()
            .gap_2()
            .child(crate::look::eyebrow(source.clone(), cx))
            .child(reading(finding.text.clone()));
        let mut links = div().flex().flex_wrap().gap_1();
        for pmid in &finding.pmids {
            let url = format!("https://pubmed.ncbi.nlm.nih.gov/{pmid}/");
            links = links.child(
                Button::new(SharedString::from(format!("citation-{id}-{pmid}")))
                    .label(format!("PubMed {pmid}"))
                    .small()
                    .outline()
                    .on_click(move |_, _, cx| cx.open_url(&url)),
            );
        }
        if !finding.pmids.is_empty() {
            row = row.child(links);
        }
        let saved = self.review.observations.iter().any(|item| item.source == source && item.finding == finding.text);
        let full = self.review.observations.len() >= MAX_OBSERVATIONS;
        let label = if saved {
            "Saved"
        } else if full {
            "Observation limit reached"
        } else {
            "Keep observation"
        };
        let item =
            Observation { source, finding: finding.text.clone(), origin: Origin::Documented, ..Default::default() };
        let keep = Button::new(SharedString::from(format!("keep-{id}")))
            .small()
            .outline()
            .label(label)
            .accessibility_label(format!("{label} · {}", finding.source))
            .disabled(saved || full)
            .on_click(cx.listener(move |this, _, window, cx| {
                this.begin_observation(item.clone(), window, cx);
                cx.notify();
            }));
        row.child(div().flex().child(tagged(format!("keep-{id}"), keep)))
    }
}
