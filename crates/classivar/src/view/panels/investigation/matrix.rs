use super::*;
use overlap::{CitationGroups, CrossLabOverlap, ReportedMentions, parse_mentions, publication_status_text};

mod overlap;

struct Column<'a> {
    evidence: &'a Evidence,
    mentions: BTreeMap<String, String>,
    title: String,
    findings: Vec<&'a Observation>,
}

impl<'a> Column<'a> {
    fn report(record: &'a Record) -> Self {
        let mentions = parse_mentions(record).into_iter().map(|(c, t)| (c, t.join(", "))).collect();
        let title = format!("{} · {}", record.label, record.year);
        Self { evidence: &record.evidence, mentions, findings: Vec::new(), title }
    }

    fn today(evidence: &'a Evidence) -> Self {
        Self { evidence, mentions: BTreeMap::new(), findings: Vec::new(), title: "My review".into() }
    }

    fn cell(&self, code: &str, mentions: Option<&ReportedMentions>, cx: &App) -> Option<Div> {
        let (mention, choice) = (self.mentions.get(code), self.evidence.get(code));
        let mut findings = self.findings.iter().filter(|item| item.codes.contains(code)).peekable();
        if mention.is_none() && choice.is_none() && findings.peek().is_none() {
            return None;
        }
        let mut cell = col_box().gap_1().when_some(mention, |d, text| d.child(mention_badge(code, text, mentions, cx)));
        cell = cell.when_some(choice, |d, choice| d.child(strength_cell(choice, cx)));
        for item in findings {
            let selector = format!("matrix-finding-{code}");
            let origin = super::editor::origin_label(item.origin);
            let state = if item.verified { format!("{origin} · Verified") } else { origin.to_owned() };
            cell = cell.child(
                col_box()
                    .gap_1()
                    .debug_selector(move || selector)
                    .child(crate::look::eyebrow(state, cx))
                    .child(reading(item.source.clone()))
                    .child(reading(item.finding.clone()))
                    .when(!item.reason.is_empty(), |d| d.child(reading(format!("My reasoning · {}", item.reason)))),
            );
        }
        Some(cell)
    }
}

fn col_box() -> Div {
    div().flex().flex_col().min_w_0()
}

fn tagged_section(selector: &'static str, title: &str, cx: &App) -> Div {
    col_box().gap_2().debug_selector(move || selector.into()).child(crate::look::eyebrow(title, cx))
}

fn mention_badge(code: &str, text: &str, mentions: Option<&ReportedMentions>, cx: &App) -> Div {
    let selector = format!("matrix-mention-{code}");
    let Some(summary) = mentions else {
        return reading(format!("Mentioned · {text}")).debug_selector(move || selector);
    };
    let common = summary.is_common(code);
    let label = if common { format!("Both mention · {text}") } else { format!("Only this report · {text}") };
    div()
        .debug_selector(move || selector)
        .px_2()
        .py_1()
        .rounded(px(6.))
        .border_1()
        .border_color(if common { crate::look::edge(cx) } else { cx.theme().border })
        .when(common, |d| d.bg(cx.theme().popover))
        .when(!common, |d| d.text_color(cx.theme().muted_foreground))
        .child(reading(label))
}

impl Workbench {
    fn matrix_conclusions(&self, index: usize, other: Option<usize>, cx: &App) -> Div {
        let reported = |i: usize| self.records[i].class.map_or("Not reported", Class::label);
        let right = match other {
            Some(i) => reported(i),
            None => match self.rules.assess_today(&to_applied(&self.today), self.today_limits()) {
                Ok(score) if !score.has_evidence => "No class yet",
                Ok(score) => score.class().map_or("Class withheld", Class::label),
                Err(_) => "Cannot score",
            },
        };
        col_box()
            .gap_2()
            .debug_selector(|| "matrix-conclusions".into())
            .child(matrix_row(crate::look::eyebrow("Class", cx), reading(reported(index)), reading(right)))
            .child(div().flex().child(super::super::picture::status_pill(self.rules, cx)))
    }

    fn matrix_columns(&self, index: usize, other: Option<usize>) -> (Column<'_>, Column<'_>) {
        let mut left = Column::report(&self.records[index]);
        let mut right = other.map_or_else(|| Column::today(&self.today), |i| Column::report(&self.records[i]));
        for item in &self.review.observations {
            if item.report == Some(index) {
                left.findings.push(item);
            } else if item.report == other {
                right.findings.push(item);
            }
        }
        (left, right)
    }

    pub(super) fn comparison_rows(&self, index: usize, other: Option<usize>, cx: &App) -> Div {
        let overlap = other.map(|o| {
            let obs = &self.review.observations;
            CrossLabOverlap::between(&self.records[index], &self.records[o], obs, index, o, self.rules)
        });
        if matches!(overlap, Some(None)) {
            return notice("Different conditions · comparison withheld", warning_fill(), warning_ink());
        }
        let overlap = overlap.flatten();
        let (left, right) = self.matrix_columns(index, other);
        let mentions = overlap.as_ref().map(|item| &item.mentions);
        let mut grid = col_box()
            .gap_2()
            .debug_selector(|| "interpretation-matrix".into())
            .child(matrix_row(
                crate::look::eyebrow("Criterion", cx),
                reading(left.title.clone()),
                reading(right.title.clone()),
            ))
            .child(self.matrix_conclusions(index, other, cx))
            .when_some(overlap.as_ref(), |g, item| {
                g.child(cross_lab_overlap_card(item, &left.title, &right.title, cx))
            });
        for c in &self.rules.criteria {
            let (a, b) = (left.cell(&c.code, mentions, cx), right.cell(&c.code, mentions, cx));
            if a.is_some() || b.is_some() {
                let missing = || reading("Not recorded").text_color(cx.theme().muted_foreground);
                grid = grid.child(matrix_row(
                    crate::look::figure(13., cx).child(c.code.clone()),
                    a.unwrap_or_else(missing),
                    b.unwrap_or_else(missing),
                ));
            }
        }
        grid.when(left.evidence.is_empty() || right.evidence.is_empty(), |g| {
            g.child(reading("Incomplete reconstruction · differences unknown"))
        })
    }
}

fn cross_lab_overlap_card(overlap: &CrossLabOverlap, left_title: &str, right_title: &str, cx: &App) -> Div {
    let note = "A shared paper may describe different people. Separate papers can describe the same people.";
    let body = col_box()
        .gap_3()
        .debug_selector(|| "cross-lab-overlap".into())
        .child(crate::look::eyebrow("Cross-lab overlap", cx))
        .child(reading(overlap.condition_line.clone()).text_color(cx.theme().muted_foreground))
        .child(crate::look::caption(cx).child(note))
        .child(citation_groups_section(&overlap.citations, left_title, right_title, cx))
        .child(mentions_summary_section(&overlap.mentions, left_title, right_title, cx))
        .child(source_overlap_section(&overlap.sources, cx));
    crate::look::card(cx).child(body)
}

fn citation_groups_section(citations: &CitationGroups, left_title: &str, right_title: &str, cx: &App) -> Div {
    let section = tagged_section("overlap-citations", "PubMed citations", cx);
    if citations.shared.is_empty() && citations.only_left.is_empty() && citations.only_right.is_empty() {
        return section
            .child(reading(publication_status_text(left_title, citations.left_status)))
            .child(reading(publication_status_text(right_title, citations.right_status)));
    }
    let mut section = section;
    for (sel, key, head, ids, note) in [
        ("overlap-pmids-shared", "shared", citations.shared_heading(), &citations.shared, None),
        (
            "overlap-pmids-left",
            "left",
            format!("Listed by {left_title} only · {}", citations.only_left.len()),
            &citations.only_left,
            CitationGroups::missing_note(left_title, citations.left_status),
        ),
        (
            "overlap-pmids-right",
            "right",
            format!("Listed by {right_title} only · {}", citations.only_right.len()),
            &citations.only_right,
            CitationGroups::missing_note(right_title, citations.right_status),
        ),
    ] {
        section = section.child(citation_group_row(sel, key, &head, ids, note, cx));
    }
    section
}

fn citation_group_row(
    selector: &'static str,
    group_key: &str,
    heading: &str,
    pmids: &[String],
    missing_note: Option<String>,
    cx: &App,
) -> Div {
    let row = col_box().gap_1().debug_selector(move || selector.into()).child(reading(heading.to_owned()));
    if let Some(note) = missing_note {
        return row.child(crate::look::caption(cx).child(note));
    }
    row.when(!pmids.is_empty(), |r| {
        r.child(div().flex().flex_wrap().gap_2().children(pmids.iter().map(|id| {
            let (url, btn_id) =
                (format!("https://pubmed.ncbi.nlm.nih.gov/{id}/"), format!("matrix-pubmed-{group_key}-{id}"));
            tagged(
                btn_id.clone(),
                crate::look::secondary_button(btn_id, format!("PubMed {id}"), cx)
                    .small()
                    .accessibility_label(format!("Open PubMed {id} ({heading})"))
                    .on_click(move |_, _, cx| cx.open_url(&url)),
            )
        })))
    })
}

fn mentions_summary_section(mentions: &ReportedMentions, left_title: &str, right_title: &str, cx: &App) -> Div {
    let section = tagged_section("overlap-mentions", "Reported code mentions", cx);
    if !mentions.has_any() {
        return section.child(reading("No criteria codes mentioned in either report"));
    }
    let common = col_box()
        .gap_1()
        .debug_selector(|| "overlap-mentions-common".into())
        .child(reading(format!("In both · {}", mentions.common_labels.len())))
        .when(!mentions.common_labels.is_empty(), |d| d.child(mention_chips(&mentions.common_labels, true, cx)));
    let mut diff = col_box().gap_1().debug_selector(|| "overlap-mentions-diff".into());
    for (title, labels) in [(left_title, &mentions.only_left), (right_title, &mentions.only_right)] {
        if !labels.is_empty() {
            diff = diff
                .child(reading(format!("Listed by {title} only · {}", labels.len())))
                .child(mention_chips(labels, false, cx));
        }
    }
    if mentions.only_left.is_empty() && mentions.only_right.is_empty() {
        diff = diff.child(reading("Differing · None"));
    }
    section.child(common).child(diff)
}

fn mention_chips(labels: &[String], common: bool, cx: &App) -> Div {
    let border = if common { crate::look::edge(cx) } else { cx.theme().border };
    div().flex().flex_wrap().gap_2().children(labels.iter().map(|label| {
        crate::look::figure(11., cx)
            .px_2()
            .py_1()
            .rounded(px(6.))
            .border_1()
            .border_color(border)
            .when(common, |d| d.bg(cx.theme().popover))
            .whitespace_normal()
            .child(label.clone())
    }))
}

fn source_overlap_section(sources: &overlap::ExactSourceOverlap, cx: &App) -> Div {
    let section = tagged_section("overlap-sources", "Exact observation and source overlap", cx);
    if sources.lines.is_empty() {
        return section.child(reading(sources.empty_message()));
    }
    section.children(
        sources
            .lines
            .iter()
            .map(|t| div().debug_selector(|| "overlap-source-match".into()).min_w_0().child(reading(t.clone()))),
    )
}

fn matrix_row(code: Div, left: Div, right: Div) -> Div {
    div()
        .flex()
        .gap_2()
        .items_start()
        .min_w_0()
        .child(div().w(px(72.)).flex_none().whitespace_normal().child(code))
        .child(div().flex_1().min_w_0().child(left))
        .child(div().flex_1().min_w_0().child(right))
}

fn strength_cell(choice: &Choice, cx: &App) -> Div {
    let width = match choice.strength {
        Strength::Supporting => 0.25,
        Strength::Moderate => 0.5,
        Strength::Strong => 0.75,
        Strength::VeryStrong | Strength::StandAlone => 1.,
    };
    let bar = div().h(px(4.)).w_full().rounded_full().bg(cx.theme().muted);
    let bar = bar.child(div().h_full().rounded_full().w(relative(width)).bg(cx.theme().foreground));
    col_box()
        .gap_1()
        .child(reading(choice.strength.label()))
        .child(bar)
        .when_some(choice.reason.clone(), |d, r| d.child(reading(r)))
}

#[cfg(test)]
mod tests {
    use classivar_core::RuleSet;
    use gpui::{Entity, TestAppContext, VisualTestContext, WindowOptions, px, size};
    use gpui_kit::component::ThemeMode;
    use gpui_kit::{AppContext, init, open_window};

    use crate::settings::{Appearance, Preferences};
    use crate::theme;
    use crate::view::{Editing, Mode, Workbench};

    fn open(cx: &mut TestAppContext, theme_mode: ThemeMode) -> (Entity<Workbench>, &mut VisualTestContext) {
        cx.update(|cx| {
            init(cx);
            cx.set_global(Appearance {
                preferences: Preferences { theme: theme_mode, ..Default::default() },
                ..Default::default()
            });
            theme::install(theme_mode, cx).unwrap();
        });
        let rules = RuleSet::builtin().unwrap();
        let (handle, workbench) = cx
            .update(|cx| {
                open_window(WindowOptions::default(), cx, |window, cx| cx.new(|cx| Workbench::new(rules, window, cx)))
            })
            .unwrap();
        (workbench, VisualTestContext::from_window(handle, cx).into_mut())
    }

    fn draw(cx: &mut VisualTestContext) {
        cx.update(|window, cx| window.draw(cx).clear(cx));
    }

    #[gpui::test]
    fn cross_lab_overlap_renders_citations_mentions_and_sources_across_themes_and_widths(cx: &mut TestAppContext) {
        use classivar_core::case::Observation;
        use classivar_sources::clinvar::parse_variation;

        let xml = include_str!("../../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
        for theme in [ThemeMode::Light, ThemeMode::Dark] {
            let (workbench, cx) = open(cx, theme);
            workbench.update_in(cx, |this, _, _| {
                this.welcome = false;
                this.set_mode(Mode::ReportedVariant);
                let data = parse_variation(xml).unwrap().unwrap();
                this.records =
                    crate::view::clinvar_records::import_plan(&data, &Default::default(), 30, "2026-11-21").records;
                this.records.retain(|r| {
                    matches!(r.source.as_ref().map(|s| s.accession.as_str()), Some("SCV000271320" | "SCV007449512"))
                });
                this.review.observations.push(Observation {
                    source: "PMID 9042909".into(),
                    finding: "Ashkenazi founder cohort".into(),
                    codes: ["PS4".into()].into_iter().collect(),
                    report: Some(0),
                    ..Default::default()
                });
                this.review.observations.push(Observation {
                    source: "PMID 9042909".into(),
                    finding: "Case-control study".into(),
                    codes: ["PS4".into()].into_iter().collect(),
                    report: Some(1),
                    ..Default::default()
                });
                this.investigate();
                this.investigation.report = Some(0);
                this.investigation.compare = Some(1);
            });
            // This test checks widths. The narrow window is tall enough that the matrix,
            // which sits below the reports on the Evidence page, is on screen without scrolling.
            for (width, height, editing) in
                [(1240., 900., Editing::Today), (960., 1800., Editing::Today), (960., 1800., Editing::Record(0))]
            {
                cx.simulate_resize(size(px(width), px(height)));
                workbench.update_in(cx, |this, _, _| this.editing = editing);
                draw(cx);
                for selector in [
                    "cross-lab-overlap",
                    "overlap-citations",
                    "overlap-pmids-shared",
                    "overlap-pmids-right",
                    "matrix-pubmed-shared-22185575",
                    "matrix-pubmed-shared-9042909",
                    "matrix-pubmed-right-18431737",
                    "overlap-mentions",
                    "overlap-mentions-common",
                    "overlap-mentions-diff",
                    "matrix-mention-PVS1",
                    "matrix-mention-PS4",
                    "matrix-mention-PS3",
                    "overlap-sources",
                    "overlap-source-match",
                ] {
                    let bounds =
                        cx.debug_bounds(selector).unwrap_or_else(|| panic!("missing {selector} at {width}x{height}"));
                    assert!(bounds.right() <= px(width), "{selector} overflowed width {width}: {bounds:?}");
                }
            }
        }
    }

    #[gpui::test]
    fn missing_publication_lists_draw_without_panicking_at_narrow_width(cx: &mut TestAppContext) {
        use classivar_sources::clinvar::parse_variation;

        let xml = include_str!("../../../../../classivar-sources/tests/fixtures/clinvar-vcv000017677.xml");
        for theme in [ThemeMode::Light, ThemeMode::Dark] {
            let (workbench, cx) = open(cx, theme);
            cx.simulate_resize(size(px(960.), px(600.)));
            workbench.update_in(cx, |this, _, _| {
                this.welcome = false;
                this.set_mode(Mode::ReportedVariant);
                let data = parse_variation(xml).unwrap().unwrap();
                this.records =
                    crate::view::clinvar_records::import_plan(&data, &Default::default(), 30, "2026-11-21").records;
                this.records.retain(|r| {
                    matches!(r.source.as_ref().map(|s| s.accession.as_str()), Some("SCV000212010" | "SCV000271320"))
                });
                this.investigate();
                this.investigation.report = Some(0);
                this.investigation.compare = Some(1);
            });
            draw(cx);
            assert!(cx.debug_bounds("cross-lab-overlap").is_some());
            assert!(cx.debug_bounds("overlap-citations").is_some());
            assert!(cx.debug_bounds("overlap-pmids-right").is_some());
            assert!(cx.debug_bounds("matrix-pubmed-right-22185575").is_some());
        }
    }

    #[gpui::test]
    fn different_conditions_never_render_cross_lab_overlap(cx: &mut TestAppContext) {
        let (workbench, cx) = open(cx, ThemeMode::Light);
        workbench.update_in(cx, |this, window, cx| {
            this.load_real_case(window, cx);
            this.investigate();
            this.investigation.report = Some(1);
            this.investigation.compare = Some(0);
        });
        draw(cx);
        assert!(cx.debug_bounds("interpretation-matrix").is_none());
        assert!(cx.debug_bounds("cross-lab-overlap").is_none());
    }
}
