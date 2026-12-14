//! The parts of the main screen, drawn from the state kept in `view.rs`.
//!
//! The screen has four areas: a top bar (what this is, which mode, save and open),
//! a case panel (variant, gene, gene sources, earlier records), the criteria list on
//! the right, and the result on the left. The result is the first thing the eye
//! should land on, so it gets the largest type and the strongest colour on screen.
//! Yellow is kept for things that block a result; everything else is quiet.
//!
//! Most functions here return an `AnyElement` (a few small helpers return a `Div`
//! or a `String`). Keeping each one small also keeps the stack use of a debug
//! build low (a single huge `render` once overflowed the stack and closed the app).

use super::*;

mod block_tip;
mod case_context;
mod column;
mod combining_table;
mod condition_pick;
mod criteria;
mod criteria_sections;
mod criterion_page;
mod criterion_row;
mod dial;
mod dial_geometry;
mod empty_track;
mod evidence_stack;
mod focus;
mod frame;
mod gene_cards;
mod gene_drawer;
mod guidance;
mod guide_page;
mod guided;
mod helper_bar;
mod helper_cards;
mod helpers;
mod review_summary;
mod source_inheritance;

pub(super) use helpers::POPULATION_BOXES;
mod hero;
mod history;
mod identity_card;
mod insights;
mod inspector;
mod interactions;
mod investigation;
mod lanes;
mod makeup;
mod picture;
mod point_axis;
mod primer;
mod rail;
mod record_fields;
mod records;
mod report_focus;
mod reported_hero;
mod results;
mod strength_ladder;
mod suggest;
mod timeline;
mod top;
mod track;
mod variant_card;
mod verdict;
mod welcome;
mod welcome_more;
pub(crate) use welcome_more::chart_sketch;
mod welcome_preview;
mod what_if;

impl Workbench {
    /// Today's evidence, scored. An earlier record is scored the way it was made, as in the history table.
    pub(super) fn score_on_screen(&self) -> Result<Assessment, classivar_core::AssessError> {
        let evidence = to_applied(self.current());
        // The gene link and the BA1 exception list limit today's class, not a lab's record.
        match self.editing {
            Editing::Today => self.rules.assess_today(&evidence, self.today_limits()),
            Editing::Record(_) => self.rules.assess_as(&evidence, classivar_core::Counting::AsRecorded),
        }
    }

    /// What today's class must respect beyond the evidence: the curator's gene-link answer,
    /// and whether the checked variant is on ClinGen's BA1 exception list.
    pub(super) fn today_limits(&self) -> classivar_core::TodayLimits {
        let allele = self.variant.identity.as_ref().and_then(|identity| identity.allele_id.as_deref());
        classivar_core::TodayLimits {
            gene: self.gene_link,
            on_ba1_exception_list: self.rules.on_ba1_exception_list(allele),
        }
    }

    /// The records that still lack a class (they are named in the verdict), and the
    /// comparison for complete records. An unfinished report still blocks the overall verdict.
    pub(super) fn compare_with_records(&self) -> (Vec<String>, Option<Reevaluation>) {
        let incomplete: Vec<String> =
            self.records.iter().filter(|r| r.class.is_none()).map(|r| format!("{} · {}", r.label, r.year)).collect();
        if self.mode != Mode::ReportedVariant {
            return (incomplete, None);
        }
        let submissions: Vec<Submission> = self
            .records
            .iter()
            .filter_map(|r| {
                Some(Submission {
                    label: r.label.clone(),
                    year: r.year,
                    reported_class: r.class?,
                    reported_tier: r.tier.clone(),
                    rule_set: None,
                    condition: Condition::compare(self.variant.condition.as_ref(), r.condition.as_ref()),
                    criteria: to_applied(&r.evidence),
                })
            })
            .collect();
        let selected = self
            .selected_latest()
            .filter(|&i| self.records[i].class.is_some())
            .map(|i| self.records[..i].iter().filter(|r| r.class.is_some()).count());
        let comparison =
            self.rules.reevaluate_selected(&submissions, &to_applied(&self.today), self.today_limits(), selected);
        (incomplete, Some(comparison))
    }
}

impl Workbench {
    fn workspace(&mut self, window: &mut Window, cx: &mut Context<Self>) -> AnyElement {
        if self.welcome && !self.has_case_data(cx) {
            return self.welcome_screen(cx);
        }
        let result = match self.score_on_screen() {
            Ok(result) => result,
            Err(error) => return self.error_screen(format!("The evidence on screen cannot be scored: {error}"), cx),
        };
        let (incomplete, reevaluation) = self.compare_with_records();
        let variant = self.variant_name(cx);
        // Worked out once per draw: the Save marker and the file message must agree.
        let unsaved = self.has_unsaved_changes(cx);
        let (background, foreground) = (cx.theme().background, cx.theme().foreground);
        let (rail, sheet) = self.measure_stage(window, cx);
        let intake = self.review_layout.case_open && self.review_first() && self.today.is_empty();
        let content = if self.show_guidance() {
            self.guidance_panel(cx)
        } else {
            self.results_panel(&result, reevaluation.as_ref(), &incomplete, variant.as_deref(), cx)
        };
        let middle = div().flex_1().min_w_0().h_full().flex().flex_col().child(content);
        let compact = self.stage.compact.get() && !self.reading;
        div()
            .size_full()
            .relative()
            .flex()
            .flex_col()
            .bg(background)
            .text_color(foreground)
            .child(self.top_bar(unsaved, cx))
            .children(self.file_status_banner(unsaved, cx))
            .when(self.review_first() && !intake, |body| body.child(self.case_context(cx)))
            .when(compact && !intake, |body| body.child(self.compact_assessment(&result, cx)))
            .child(self.stage_row(middle, (rail, sheet), variant.as_deref(), cx))
            .children(self.confirm_modal(cx))
            .into_any_element()
    }
}

impl Workbench {
    /// While a question waits on screen, it owns the keyboard: its window takes
    /// the focus and traps Tab (see `confirm_modal`). Enter and Space keep their
    /// normal meaning on the answer that has the focus; Escape (and the window's
    /// Cancel button) is handled by the global key observer. With no focus at all
    /// Tab has nowhere to start from (a fresh window, or one whose question just
    /// closed), so the page holds it until a control does.
    fn settle_focus(&self, window: &mut Window, cx: &mut Context<Self>) {
        if self.confirm.is_some() && !self.handles.confirm_focus.contains_focused(window, cx) {
            window.focus(&self.handles.confirm_focus, cx);
        } else if self.confirm.is_none() && window.focused(cx).is_none() {
            window.focus(&self.handles.page_focus, cx);
        }
    }

    /// Note how much room the picture and the rail have in a window this size.
    /// Returns whether the rail shows and how wide the editor sheet is (0 when hidden).
    fn measure_stage(&self, window: &Window, cx: &App) -> (bool, f32) {
        let (width, height) = (f32::from(window.viewport_size().width), f32::from(window.viewport_size().height));
        let review = self.review_first();
        let scale = crate::settings::current(cx).text_size.scale();
        let rail = if review {
            self.mode == Mode::ReportedVariant && (width >= 1500. || self.review_layout.history_open)
        } else {
            width >= rail::RAIL_FROM
        };
        let focused = self.about.is_some()
            || self.guide_open.is_some()
            || self.raising.is_some()
            || self.gene_cards_open
            || self.review_layout.case_open
            || self.investigation.open
            || self.review_layout.primer
            || self.review_layout.summary
            || self.helper_entries().iter().any(|entry| entry.open);
        let sheet = if self.reading {
            0.
        } else if review && width < 1100. * scale {
            width - 32.
        } else if review {
            crate::settings::current(cx).panel_width.review_width(
                width,
                if rail && width >= 1100. { rail_width(width) + 16. } else { 0. },
                focused,
            )
        } else {
            crate::settings::current(cx).panel_width.sheet_width(width)
        };
        self.stage.rail_shown.set(rail);
        self.stage.rail_width.set(rail_width(width));
        self.stage.width.set(stage_width(width, rail.then(|| rail_width(width)), sheet));
        self.stage.compact.set(review && width < 1100. * scale);
        // The top bar, the banner, the stage toolbar and the class readout under the dial take about 330 px.
        self.stage.height.set(height - 330.);
        (rail, sheet)
    }

    /// The row under the top bar: the rail, the middle panel and the editor sheet.
    fn stage_row(&self, middle: Div, (rail, sheet): (bool, f32), variant: Option<&str>, cx: &mut Context<Self>) -> Div {
        div()
            .flex()
            .flex_1()
            .min_h_0()
            .gap_4()
            .px_4()
            .pb_4()
            .when(rail && !self.stage.compact.get(), |body| body.child(self.rail(variant, cx)))
            .when(self.review_first() && !self.reading, |body| body.child(self.criteria_panel(sheet, cx)))
            .when(!self.stage.compact.get() || self.reading, |body| body.child(middle))
            .when(!self.review_first() && !self.reading, |body| body.child(self.criteria_panel(sheet, cx)))
    }
}

impl Workbench {
    /// Today's evidence, guided or free, uses the review layout: the case bar on top and the
    /// questions or criteria in the widest column. An earlier lab's record keeps the sheet.
    pub(super) fn review_first(&self) -> bool {
        self.editing == Editing::Today
    }
}

impl Render for Workbench {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.settle_focus(window, cx);
        if let Some(gene) = self.pending_gene_box.take() {
            self.boxes.gene.update(cx, |input, cx| input.set_value(gene, window, cx));
        }
        let frame = self.frame(cx);
        div()
            .size_full()
            .flex()
            .flex_col()
            .font_family(cx.theme().font_family.clone())
            .track_focus(&self.handles.page_focus)
            .child(frame)
            .child(div().flex_1().min_h_0().child(self.workspace(window, cx)))
    }
}

/// A section of the explanation inside the stage: its title, then its content
/// (usually a card). Space separates sections, not lines.
fn explanation_section(title: &str) -> Div {
    div().pt_4().flex().flex_col().gap_3().child(crate::look::section_head(title))
}

/// The width of the reports rail at the left, growing with the window like the sheet.
fn rail_width(window: f32) -> f32 {
    (window * 0.16).clamp(rail::RAIL_WIDTH, 300.)
}

/// The room left for the picture inside the middle panel. `rail` is its width, when shown.
fn stage_width(window: f32, rail: Option<f32>, sheet: f32) -> f32 {
    let rail = rail.map_or(0., |rail| rail + 16.);
    let sheet = if sheet > 0. { sheet + 16. } else { 0. };
    // The page margins (32) and the stage's own padding (64).
    (window - 32. - rail - sheet - 64.).max(240.)
}

#[cfg(test)]
mod tests {
    use super::{rail_width, stage_width};
    use crate::settings::PanelWidth;

    #[test]
    fn the_rail_and_the_sheet_grow_with_a_wide_window_and_keep_their_size_in_a_small_one() {
        assert_eq!(PanelWidth::Balanced.sheet_width(960.), 340.);
        assert_eq!(PanelWidth::Balanced.sheet_width(1240.), 372.);
        assert_eq!(PanelWidth::Balanced.sheet_width(1920.), 560.);
        assert_eq!(rail_width(1240.), 236.);
        assert_eq!(rail_width(1920.), 300.);
        let wide = stage_width(1920., Some(rail_width(1920.)), PanelWidth::Balanced.sheet_width(1920.));
        assert!(wide > 900., "a maximized window leaves room for two columns of sections ({wide})");
    }
}
