//! Public annotations are shown for the checked allele, never the case text or patient details.
use super::*;
use crate::view::investigation::Provider;
use classivar_core::variant::SmallChange;
use classivar_sources::Finding;

impl Workbench {
    pub(super) fn public_sources(&self, cx: &mut Context<Self>) -> Div {
        let Some(allele) = self.checked_change(cx) else {
            let label = if self.variant_identity_is_current(cx) {
                "Public sources need one changed base, or an insertion, deletion or duplication of at most 49 bases, on GRCh38"
            } else {
                "Check a variant to look up public evidence"
            };
            return div().flex().items_center().flex_wrap().gap_2().child(reading(label)).child(
                crate::look::secondary_button("public-variant", "Go to Variant", cx)
                    .small()
                    .accessibility_label("Open the Variant step to check the variant")
                    .on_click(cx.listener(|this, _, _, cx| {
                        this.go_to(Step::Variant);
                        cx.notify();
                    })),
            );
        };
        let panel = crate::look::form_section("Public sources", true, cx)
            .child(crate::look::caption(cx).child(format!("GRCh38 · {allele}")));
        let mut actions = div().flex().flex_wrap().gap_2();
        let mut results = div().flex().flex_col().gap_2();
        for provider in Provider::ALL.into_iter().filter(|provider| provider.covers(&allele)) {
            let state = self.investigation.searches.get(&provider).filter(|s| s.allele == allele).map(|s| &s.results);
            actions = actions.child(self.provider_button(provider, state, cx));
            if let Some(reply) = state {
                results = results.child(self.provider_results(provider, &allele, reply, cx));
            }
        }
        if !Provider::ProtVar.covers(&allele) {
            let note = "ProtVar covers single-base changes only, so it is not asked about this variant.";
            actions = actions.child(tagged("protvar-not-covered".into(), reading(note)));
        }
        panel.child(actions).children(self.tool_before_scores(&allele, cx)).child(results)
    }

    /// The choice of one prediction tool, shown while a found score waits for it.
    fn tool_before_scores(&self, allele: &SmallChange, cx: &mut Context<Self>) -> Option<Div> {
        let searches = self.investigation.searches.values().filter(|search| &search.allele == allele);
        let waits = searches.into_iter().any(|search| match &search.results {
            Lookup::Done(data) => data.value.iter().any(|finding| self.hides_score(finding)),
            _ => false,
        });
        let why = "Choose one prediction tool before you see its result, and use it for the whole case. Scores stay hidden until then.";
        waits.then(|| div().flex().flex_col().gap_2().child(self.predictor_tools(cx)).child(reading(why)))
    }

    fn provider_button(&self, provider: Provider, state: Option<&Lookup<Vec<Finding>>>, cx: &mut Context<Self>) -> Div {
        let id = provider.id();
        let action = match state {
            Some(Lookup::Loading) => "Checking",
            Some(Lookup::Done(_)) => "Refresh",
            Some(Lookup::Failed(_)) => "Retry",
            _ => "Check",
        };
        let button = crate::look::secondary_button(format!("fetch-{id}"), format!("{action} {}", provider.label()), cx)
            .small()
            .disabled(matches!(state, Some(Lookup::Loading)))
            .on_click(cx.listener(move |this, _, _, cx| {
                this.lookup_public(provider, cx);
            }));
        tagged(format!("fetch-{id}"), button)
    }

    fn provider_results(
        &self,
        provider: Provider,
        allele: &SmallChange,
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
                    let source = source_line(provider.label(), &finding.source);
                    let source = format!("{source} · GRCh38 {allele} · {}", data.fetched_on);
                    panel = panel.child(self.public_row(format!("{id}-{i}"), source, finding, cx));
                }
                panel
            }
            _ => panel,
        }
    }

    fn public_row(&self, id: String, source: String, finding: &Finding, cx: &mut Context<Self>) -> Div {
        let row =
            crate::look::sunken(cx).w_full().flex().flex_col().gap_2().child(crate::look::eyebrow(source.clone(), cx));
        if self.hides_score(finding) {
            let hidden = "Score found. It stays hidden until you choose one prediction tool.";
            return row.child(tagged(format!("hidden-{id}"), reading(hidden)));
        }
        let mut row = row.child(reading(finding.text.clone()));
        let mut links = div().flex().flex_wrap().gap_2();
        for pmid in &finding.pmids {
            let url = format!("https://pubmed.ncbi.nlm.nih.gov/{pmid}/");
            links = links.child(
                crate::look::secondary_button(format!("citation-{id}-{pmid}"), format!("PubMed {pmid}"), cx)
                    .small()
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
        let keep = crate::look::secondary_button(format!("keep-{id}"), label, cx)
            .small()
            .accessibility_label(format!("{label} · {}", finding.source))
            .disabled(saved || full)
            .on_click(cx.listener(move |this, _, window, cx| {
                this.begin_observation(item.clone(), window, cx);
                cx.notify();
            }));
        row.child(div().flex().child(tagged(format!("keep-{id}"), keep)))
    }
}

/// The service and its dataset, each named once: `gnomAD v4.1 exomes`, `Ensembl VEP · REVEL`.
fn source_line(service: &str, source: &str) -> String {
    let dataset = source.strip_suffix(')').and_then(|text| text.rsplit_once(" (")).map_or(source, |(name, _)| name);
    if dataset.starts_with(service) { dataset.to_string() } else { format!("{service} · {dataset}") }
}

#[cfg(test)]
mod tests {
    use super::source_line;

    #[test]
    fn a_service_is_named_once_beside_its_dataset() {
        assert_eq!(source_line("gnomAD v4.1", "gnomAD v4.1 exomes"), "gnomAD v4.1 exomes");
        assert_eq!(source_line("gnomAD v4.1", "gnomAD v4.1"), "gnomAD v4.1");
        assert_eq!(source_line("gnomAD v4.1", "REVEL (gnomAD v4.1)"), "gnomAD v4.1 · REVEL");
        assert_eq!(source_line("EMBL-EBI ProtVar", "CADD (ProtVar)"), "EMBL-EBI ProtVar · CADD");
        assert_eq!(source_line("Ensembl VEP", "PubMed (Ensembl VEP)"), "Ensembl VEP · PubMed");
    }
}
