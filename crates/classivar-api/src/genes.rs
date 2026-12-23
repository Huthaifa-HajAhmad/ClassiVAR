use super::{Failure, Results, rows};
use classivar_sources::{clingen, cspec, g2p, panelapp};
use serde_json::json;

pub(super) fn clingen_rows(result: clingen::ClinGenGene) -> Vec<serde_json::Value> {
    result
        .curations
        .into_iter()
        .map(|c| {
            let disease_id = c.disease_id.trim();
            let mut details = vec![c.classification.as_str(), c.inheritance.as_str()];
            if !disease_id.is_empty() {
                details.push(disease_id);
            }
            details.push(c.expert_panel.as_str());
            details.push(c.classified_on.as_str());
            let mut row = json!({
                "title": c.disease,
                "detail": details.join(" · "),
            });
            if !disease_id.is_empty() {
                row["disease_id"] = json!(disease_id);
            }
            row
        })
        .collect()
}

pub(super) fn search(provider: &str, gene: &str) -> Results {
    let found =
        match provider {
            "clingen" => rows(clingen::lookup_gene(gene)?, clingen_rows),
            "g2p" => rows(g2p::lookup_gene(gene)?, |result| {
                result
                    .records
                    .into_iter()
                    .map(|r| {
                        json!({
                            "title":r.disease,
                            "detail":format!("{} · {} · {}",r.confidence,r.genotype,r.molecular_mechanism)
                        })
                    })
                    .collect()
            }),
            "cspec" => rows(cspec::lookup_gene(gene)?, |specs| {
                specs
                    .into_iter()
                    .map(|s| {
                        json!({
                            "title":s.title, "detail":format!("v{} · {}",s.version,cspec::specification_url(&s))
                        })
                    })
                    .collect()
            }),
            "panelapp-uk" | "panelapp-au" => {
                let instance = match provider {
                    "panelapp-uk" => panelapp::Instance::England,
                    _ => panelapp::Instance::Australia,
                };
                rows(panelapp::lookup_gene(instance, gene)?, |result| {
                    result.entries.into_iter().map(|e| json!({
                    "title":e.panel_name,
                    "detail":format!("v{} · {} · {}",e.panel_version,e.confidence.label(),e.mode_of_inheritance)
                })).collect()
                })
            }
            _ => return Err(Failure::Invalid("Unknown evidence source.".into())),
        };
    Ok(found)
}
