//! Import submissions only for the current ClinVar lookup.

use classivar_sources::clinvar;

use super::clinvar_records::{import_plan, import_summary};
use super::*;

impl Workbench {
    /// Fetch the variation's submissions from ClinVar, then add them as records.
    pub(super) fn import_clinvar(&mut self, cx: &mut Context<Self>) {
        let Some(id) = self.clinvar_variation_id(cx) else { return };
        self.start_clinvar_import(move || crate::diagnostics::timed("clinvar", || clinvar::lookup_variation(id)), cx);
    }

    /// Start one ClinVar import in the background. `work` makes the call, so a
    /// test can supply the answer without the network.
    pub(super) fn start_clinvar_import(
        &mut self,
        work: impl FnOnce() -> Result<Fetched<Option<clinvar::ClinVarVariation>>, SourceError> + Send + 'static,
        cx: &mut Context<Self>,
    ) {
        self.variant.clinvar = Lookup::Loading;
        self.variant.clinvar_id += 1;
        let clinvar_id = self.variant.clinvar_id;
        self.variant._tasks.push(cx.spawn(async move |this, cx| {
            let result = cx.background_spawn(async move { work() }).await;
            this.update(cx, |this, cx| {
                if this.variant.clinvar_id == clinvar_id {
                    this.finish_clinvar_import(result, cx);
                }
            })
            .ok();
        }));
        cx.notify();
    }

    pub(super) fn finish_clinvar_import(
        &mut self,
        result: Result<Fetched<Option<clinvar::ClinVarVariation>>, SourceError>,
        cx: &mut Context<Self>,
    ) {
        match result {
            Ok(fetched) => {
                if let Some(variation) = &fetched.value {
                    let existing = self.records.iter().filter_map(|r| r.source.as_ref().map(|s| s.accession.clone()));
                    let room = MAX_RECORDS.saturating_sub(self.records.len());
                    let plan = import_plan(variation, &existing.collect(), room, &fetched.fetched_on);
                    // A successful import is news, not a warning; only an import that added nothing needs attention.
                    let summary = import_summary(&plan, &variation.accession);
                    self.file_status =
                        Some(if plan.records.is_empty() { Status::attention(summary) } else { Status::done(summary) });
                    let open_reports = matches!(self.step, Step::Variant | Step::Condition) && !plan.records.is_empty();
                    if !plan.records.is_empty() {
                        // The case now has reports, so the result can compare with them.
                        self.mode = Mode::ReportedVariant;
                    }
                    self.records.extend(plan.records);
                    if open_reports {
                        self.investigate();
                    } else if self.investigation.report.is_none() && !self.records.is_empty() {
                        // Imported while the Evidence page is open: show the reports at once.
                        self.investigation.report = self.selected_latest().or(Some(0));
                    }
                    self.next_record = Self::next_record_number(&self.records);
                } else {
                    self.file_status = Some(Status::attention("ClinVar says it has no such variation."));
                }
                self.variant.clinvar = Lookup::Done(fetched);
            }
            Err(error) => self.variant.clinvar = Lookup::Failed(error.to_string()),
        }
        cx.notify();
    }
}
