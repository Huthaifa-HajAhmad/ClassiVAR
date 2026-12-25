//! Search results live only in the open investigation. A chosen finding becomes an observation.
use super::*;
use classivar_core::variant::SmallChange;
use classivar_sources::{Finding, gnomad, protvar, vep};

/// The same public sources that the browser app asks, in the same order.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(in crate::view) enum Provider {
    GnomAd,
    ProtVar,
    Ensembl,
}

impl Provider {
    pub const ALL: [Self; 3] = [Self::GnomAd, Self::ProtVar, Self::Ensembl];
    pub fn label(self) -> &'static str {
        match self {
            Self::GnomAd => "gnomAD v4.1",
            Self::ProtVar => "EMBL-EBI ProtVar",
            Self::Ensembl => "Ensembl VEP",
        }
    }
    pub fn id(self) -> &'static str {
        match self {
            Self::GnomAd => "gnomad",
            Self::ProtVar => "protvar",
            Self::Ensembl => "ensembl",
        }
    }
    /// ProtVar looks at changed amino acids, so it covers single-base changes only.
    pub fn covers(self, change: &SmallChange) -> bool {
        self != Self::ProtVar || matches!(change, SmallChange::Substitution(_))
    }
    fn lookup(self, change: &SmallChange) -> Result<Vec<Finding>, String> {
        match (self, change) {
            (Self::GnomAd, _) => gnomad::lookup(change),
            (Self::ProtVar, SmallChange::Substitution(allele)) => protvar::lookup(*allele),
            (Self::ProtVar, SmallChange::Indel(_)) => return Err("it covers single-base changes only".into()),
            (Self::Ensembl, _) => vep::lookup(change),
        }
        .map_err(|e| e.to_string())
    }
}

pub(in crate::view) struct Search {
    pub allele: SmallChange,
    pub results: Lookup<Vec<Finding>>,
    _task: Task<()>,
}

impl Workbench {
    pub(in crate::view) fn checked_change(&self, cx: &App) -> Option<SmallChange> {
        if !self.variant_identity_is_current(cx) {
            return None;
        }
        SmallChange::from_grch38(self.variant.identity.as_ref()?.grch38.as_deref()?)
    }

    pub(in crate::view) fn lookup_public(&mut self, provider: Provider, cx: &mut Context<Self>) {
        self.fetch_public(provider, move |allele| provider.lookup(&allele), cx);
    }

    pub(in crate::view) fn fetch_public(
        &mut self,
        provider: Provider,
        work: impl FnOnce(SmallChange) -> Result<Vec<Finding>, String> + Send + 'static,
        cx: &mut Context<Self>,
    ) {
        let Some(allele) = self.checked_change(cx) else { return };
        let asked = allele.clone();
        let pending = cx.background_spawn(async move { work(asked) });
        let expected = allele.clone();
        let task = cx.spawn(async move |this, cx| {
            let result = pending.await;
            this.update(cx, |this, cx| {
                let Some(search) = this.investigation.searches.get_mut(&provider) else { return };
                if search.allele != expected {
                    return;
                }
                search.results = match result {
                    Ok(value) => Lookup::Done(Fetched {
                        source: provider.label(),
                        fetched_on: classivar_sources::utc_today(),
                        value,
                    }),
                    Err(reason) => Lookup::Failed(reason),
                };
                cx.notify();
            })
            .ok();
        });
        self.investigation.searches.insert(provider, Search { allele, results: Lookup::Loading, _task: task });
        cx.notify();
    }
}
