//! The gene sources in the right panel: while open they take the place of the
//! evidence form, one source under the other. Every record is a button; a click
//! takes it as the condition of what is being edited (today's case, or the open
//! earlier report), and Back returns to the form.
//! The curator can change the inheritance afterwards.

use classivar_core::{Condition, Inheritance, MAX_CONDITION_CHARS};
use classivar_sources::clingen::Curation;
use classivar_sources::panelapp::PanelAppGene;

use super::*;
use crate::view::variant::curation_is_chosen;

/// What a click on a record takes.
#[derive(Clone)]
pub(super) enum Picked {
    /// A ClinGen rating: on today's case it also suggests the gene answer.
    ClinGen(Curation),
    /// A condition from G2P or PanelApp, and the source's name for the banner.
    Named(Condition, &'static str),
}

/// One record as a button: its name, a line about it, an optional rating, and the condition it gives.
struct Row {
    id: String,
    name: String,
    meta: String,
    rating: Option<(String, Rgba, Rgba)>,
    chosen: bool,
    picked: Picked,
}

impl Workbench {
    /// The condition the sources are choosing.
    fn scope_condition(&self) -> Option<&Condition> {
        match self.sources_for {
            Editing::Today => self.variant.condition.as_ref(),
            Editing::Record(i) => self.records.get(i).and_then(|r| r.condition.as_ref()),
        }
    }

    pub(super) fn gene_drawer(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        if !self.gene_cards_open || matches!(self.gene.clingen, Lookup::Idle) {
            return None;
        }
        let g = &self.gene;
        let columns = div()
            .flex()
            .flex_col()
            .gap_6()
            .child(self.drawer_column("ClinGen validity", &g.clingen, describe_clingen, self.clingen_rows(), cx))
            .child(self.drawer_column("Gene2Phenotype", &g.g2p, describe_g2p, self.g2p_rows(), cx))
            .child(self.drawer_column(
                "PanelApp England",
                &g.england,
                describe_panelapp,
                panel_rows("england", &g.england, self.scope_condition()),
                cx,
            ))
            .child(self.drawer_column(
                "PanelApp Australia",
                &g.australia,
                describe_panelapp,
                panel_rows("australia", &g.australia, self.scope_condition()),
                cx,
            ))
            .child(self.specifications(cx));
        let body = div()
            .id("gene-drawer-body")
            .flex_1()
            .min_h_0()
            .overflow_y_scroll()
            .px(px(24. * crate::settings::current(cx).density.scale()))
            .py(px(20. * crate::settings::current(cx).density.scale()))
            .child(columns);
        Some(div().flex_1().min_h_0().flex().flex_col().child(self.drawer_head(cx)).child(body).into_any_element())
    }

    fn specifications(&self, cx: &mut Context<Self>) -> Div {
        let section = div().flex().flex_col().gap_2().child(crate::look::section_head("Gene-specific specifications"));
        match &self.gene.cspec {
            Lookup::Idle => section,
            Lookup::Loading => section.child(crate::look::caption(cx).child("Checking ClinGen CSpec...")),
            Lookup::Failed(e) => {
                section.child(notice(format!("Could not check ClinGen CSpec: {e}"), warning_fill(), warning_ink()))
            }
            Lookup::Done(data) => section
                .child(crate::look::caption(cx).child(format!(
                    "{} released | ClinGen CSpec | {}",
                    data.value.len(),
                    data.fetched_on
                )))
                .children(data.value.iter().map(|spec| {
                    let url = classivar_sources::cspec::specification_url(spec);
                    div()
                        .flex()
                        .flex_col()
                        .gap_1()
                        .child(crate::look::body().child(spec.title.clone()))
                        .child(crate::look::caption(cx).child(spec.diseases.join(", ")))
                        .child(
                            crate::look::secondary_button(
                                format!("open-spec-{}", spec.id),
                                format!("Open {} v{}", spec.id, spec.version),
                                cx,
                            )
                            .small()
                            .on_click(move |_, _, cx| cx.open_url(&url)),
                        )
                })),
        }
    }

    fn drawer_head(&self, cx: &mut Context<Self>) -> Div {
        let (border, muted) = (cx.theme().border, cx.theme().muted_foreground);
        let target = match self.sources_for {
            Editing::Today => "today's case".to_string(),
            Editing::Record(i) => self.records.get(i).map_or(String::new(), |r| r.label.clone()),
        };
        let back = crate::look::quiet_button("gene-drawer-close", "Back")
            .icon(Icon::new(IconName::ChevronLeft))
            .accessibility_label("Back to the evidence")
            .tooltip("Back to the evidence")
            .small()
            .on_click(cx.listener(|this, _, _, cx| {
                this.gene_cards_open = false;
                cx.notify();
            }));
        div()
            .flex()
            .flex_col()
            .gap_2()
            .px(px(24. * crate::settings::current(cx).density.scale()))
            .pt_3()
            .pb_4()
            .border_b_1()
            .border_color(border)
            .child(div().flex().child(back))
            .child(crate::look::eyebrow(format!("Gene sources · {}", self.case_gene), cx))
            .child(crate::look::title().child("Choose the condition"))
            .child(
                super::focus::reading(format!(
                    "Click a record to use it as the condition of {target}. Sources are expert opinion about the gene, not your variant."
                ))
                .text_color(muted),
            )
    }

    /// One source: its name, its state or its answer in one line, and its records.
    fn drawer_column<T>(
        &self,
        title: &'static str,
        lookup: &Lookup<T>,
        describe: fn(&Fetched<T>) -> (String, Vec<String>),
        rows: Vec<Row>,
        cx: &mut Context<Self>,
    ) -> Div {
        let column = div().flex().flex_col().gap_2().child(crate::look::section_head(title));
        match lookup {
            Lookup::Idle => column,
            Lookup::Loading => column.child(crate::look::caption(cx).child("Checking…")),
            Lookup::Failed(message) => column.child(notice(
                format!("Could not check: {message}. This is not \"nothing found\"."),
                warning_fill(),
                warning_ink(),
            )),
            Lookup::Done(found) => column
                .child(crate::look::caption(cx).child(format!("{} Fetched {}.", describe(found).0, found.fetched_on)))
                .children(rows.into_iter().map(|row| self.pick_row(row, cx))),
        }
    }

    fn clingen_rows(&self) -> Vec<Row> {
        let Lookup::Done(found) = &self.gene.clingen else { return Vec::new() };
        found
            .value
            .curations
            .iter()
            .enumerate()
            .map(|(i, c)| Row {
                id: format!("pick-clingen-{i}"),
                name: c.disease.clone(),
                meta: format!("{} · {} · {} · {}", c.inheritance, c.classification, c.expert_panel, c.classified_on),
                rating: None,
                chosen: curation_is_chosen(self.scope_condition(), c),
                picked: Picked::ClinGen(c.clone()),
            })
            .collect()
    }

    fn g2p_rows(&self) -> Vec<Row> {
        let Lookup::Done(found) = &self.gene.g2p else { return Vec::new() };
        found
            .value
            .records
            .iter()
            .enumerate()
            .map(|(i, r)| {
                let condition = named(&r.disease, r.inheritance());
                Row {
                    id: format!("pick-g2p-{i}"),
                    name: r.disease.clone(),
                    meta: format!("{} · {} · {}", r.confidence, r.genotype.replace('_', " "), r.molecular_mechanism),
                    rating: None,
                    chosen: self.scope_condition() == Some(&condition),
                    picked: Picked::Named(condition, "Gene2Phenotype"),
                }
            })
            .collect()
    }

    /// A record as a button. The chosen one is marked by its edge, fill and tick, not by words.
    fn pick_row(&self, row: Row, cx: &mut Context<Self>) -> AnyElement {
        let theme = cx.theme();
        let (ink, muted, border) = (theme.foreground, theme.muted_foreground, theme.border);
        let style = ButtonCustomVariant::new(cx)
            .color(if row.chosen { theme.muted } else { theme.transparent })
            .foreground(ink)
            .hover(if row.chosen { theme.muted } else { theme.accent })
            .active(theme.muted);
        let rating = row.rating.map(|(word, back, text)| {
            crate::look::caption(cx).flex_none().px_2().rounded(px(6.)).bg(back).text_color(text).child(word)
        });
        let tick = Icon::new(if row.chosen { IconName::CircleCheck } else { IconName::Plus })
            .w(px(16.))
            .h(px(16.))
            .flex_none()
            .text_color(if row.chosen { ink } else { muted });
        let (picked, selector) = (row.picked, row.id.clone());
        let button = Button::new(SharedString::from(row.id))
            .custom(style)
            .w_full()
            .h_auto()
            .rounded(px(crate::look::CARD_RADIUS))
            .border_1()
            .border_color(if row.chosen { crate::look::edge(cx) } else { border })
            .selected(row.chosen)
            .toggled(row.chosen)
            .accessibility_label(format!("Use {} as the condition", row.name))
            .tooltip("Use as the condition")
            .child(row_body(row.name, row.meta, rating, tick, cx))
            .on_click(cx.listener(move |this, _, window, cx| this.take_pick(picked.clone(), window, cx)));
        div().w_full().debug_selector(move || selector).child(button).into_any_element()
    }
}

/// Inside a record's button: the name (wrapping), the rating pill and facts under it, and the tick.
fn row_body(name: String, meta: String, rating: Option<Div>, tick: Icon, cx: &App) -> Div {
    let words = div()
        .flex_1()
        .min_w_0()
        .flex()
        .flex_col()
        .items_start()
        .gap_1()
        .child(crate::look::body().w_full().text_left().font_weight(FontWeight::SEMIBOLD).child(name))
        .child(
            div()
                .w_full()
                .flex()
                .flex_wrap()
                .items_center()
                .gap_2()
                .children(rating)
                .child(crate::look::caption(cx).text_left().child(meta)),
        );
    div().w_full().flex().items_start().gap_3().py_2().child(words).child(tick)
}

/// A condition by name only, from a source that gives no MONDO id.
fn named(name: &str, inheritance: Inheritance) -> Condition {
    Condition { name: name.trim().chars().take(MAX_CONDITION_CHARS).collect(), mondo: None, inheritance }
}

/// PanelApp's panels as rows, each with its traffic-light rating in words and colour.
fn panel_rows(key: &str, lookup: &Lookup<PanelAppGene>, chosen: Option<&Condition>) -> Vec<Row> {
    let Lookup::Done(found) = lookup else { return Vec::new() };
    found
        .value
        .entries
        .iter()
        .enumerate()
        .map(|(i, e)| {
            let condition = named(&e.panel_name, e.inheritance());
            let (back, text) = crate::design::panel_rating(e.confidence);
            let mode = if e.mode_of_inheritance.is_empty() { "inheritance not given" } else { &e.mode_of_inheritance };
            Row {
                id: format!("pick-{key}-{i}"),
                name: e.panel_name.clone(),
                meta: format!("v{} · {mode}", e.panel_version),
                rating: Some((e.confidence.label().to_string(), back, text)),
                chosen: chosen == Some(&condition),
                picked: Picked::Named(condition, "PanelApp"),
            }
        })
        .collect()
}
