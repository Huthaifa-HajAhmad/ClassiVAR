//! The gene sources: ClinGen, G2P, ClinGen CSPEC and the two PanelApps.

use classivar_core::{Inheritance, is_mondo_id};
use classivar_sources::{clingen, cspec, g2p, panelapp};

use super::answer::{GeneLink, LookupItem};
use super::{Failure, Results, rows};

pub(super) fn clingen_row(curation: clingen::Curation) -> LookupItem {
    let disease_id = Some(curation.disease_id.trim().to_string()).filter(|id| is_mondo_id(id));
    let mut details = vec![curation.classification.as_str(), curation.inheritance.as_str()];
    details.extend(disease_id.as_deref());
    details.extend([curation.expert_panel.as_str(), curation.classified_on.as_str()]);
    LookupItem {
        detail: details.join(" · "),
        gene_link: Some(GeneLink {
            disease_id,
            inheritance: Inheritance::from_clingen(&curation.inheritance),
            support: curation.support(),
            suggested_decision: Some(curation.suggested_decision()),
            rating: curation.classification,
        }),
        title: curation.disease,
        ..LookupItem::default()
    }
}

pub(super) fn g2p_row(record: g2p::G2pRecord) -> LookupItem {
    LookupItem {
        detail: format!("{} · {} · {}", record.confidence, record.genotype, record.molecular_mechanism),
        gene_link: Some(GeneLink {
            disease_id: None,
            inheritance: record.inheritance(),
            support: record.support(),
            suggested_decision: None,
            rating: record.confidence,
        }),
        title: record.disease,
        ..LookupItem::default()
    }
}

pub(super) fn panel_row(entry: panelapp::PanelEntry) -> LookupItem {
    let rating = entry.confidence.label();
    LookupItem {
        detail: format!("v{} · {rating} · {}", entry.panel_version, entry.mode_of_inheritance),
        gene_link: Some(GeneLink {
            disease_id: None,
            inheritance: entry.inheritance(),
            support: entry.support(),
            suggested_decision: None,
            rating: rating.into(),
        }),
        title: entry.panel_name,
        ..LookupItem::default()
    }
}

fn specification_row(specification: cspec::Specification) -> LookupItem {
    LookupItem {
        detail: format!("v{}", specification.version),
        url: Some(cspec::specification_url(&specification)),
        title: specification.title,
        ..LookupItem::default()
    }
}

fn panels(instance: panelapp::Instance, gene: &str) -> Results {
    let found = panelapp::lookup_gene(instance, gene)?;
    Ok(rows(found, |result| result.entries.into_iter().map(panel_row).collect()))
}

pub(super) fn search(provider: &str, gene: &str) -> Results {
    match provider {
        "clingen" => {
            Ok(rows(clingen::lookup_gene(gene)?, |result| result.curations.into_iter().map(clingen_row).collect()))
        }
        "g2p" => Ok(rows(g2p::lookup_gene(gene)?, |result| result.records.into_iter().map(g2p_row).collect())),
        "cspec" => Ok(rows(cspec::lookup_gene(gene)?, |found| found.into_iter().map(specification_row).collect())),
        "panelapp-uk" => panels(panelapp::Instance::England, gene),
        "panelapp-au" => panels(panelapp::Instance::Australia, gene),
        _ => Err(Failure::Invalid("Unknown evidence source.".into())),
    }
}
