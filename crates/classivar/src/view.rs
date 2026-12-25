//! The main screen. Two paths:
//! - New variant: tick the criteria you apply; see points, class and why.
//! - Reported variant: enter what earlier records used, apply today's evidence,
//!   and see what changed and whether the class holds.
//!
//! The curator decides every criterion; the screen only adds up and explains.

use std::cell::Cell;
use std::collections::BTreeMap;
use std::rc::Rc;

use classivar_core::{
    Applied, Assessment, CaseFile, Category, Class, Condition, Consistency, Criterion, Direction, GeneDecision,
    MAX_LAB_CHARS, MAX_REASON_CHARS, MAX_RECORDS, MAX_VARIANT_CHARS, RecordSource, Reevaluation, ReportDate, RuleSet,
    RuleSetRef, SavedRecord, Strength, Submission, Verdict, Warning, rules::ReviewStatus,
};
use std::path::PathBuf;

use classivar_sources::{
    Fetched, SourceError,
    clingen::{self, ClinGenGene},
    g2p::{self, G2pGene},
    panelapp::{self, Confidence, Instance, PanelAppGene},
};
use gpui_kit::component::{
    ActiveTheme, Disableable, Icon, IconName, Selectable, Sizable,
    button::{Button, ButtonCustomVariant, ButtonVariants},
    input::{Input, InputEvent, InputState},
};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::*;

use crate::design::{
    CLASSES, caption, class_fill, class_ink, confirm_fill, confirm_ink, direction_colour, direction_ink, scrim,
    warning_fill, warning_ink,
};
use crate::status::{Status, Tone};

mod actions;
mod case_io;
mod clinvar_import;
mod clinvar_records;
mod confirm;
mod describe;
mod evidence;
mod file_io;
mod gene;
mod guided;
mod helper_state;
#[cfg(test)]
mod layering;
#[cfg(test)]
mod real_case;
#[cfg(test)]
mod ui_tests;

use helper_state::{AssayRoute, Helpers, PhenotypeGenes, new_box};
mod investigation;
mod navigation;
mod panels;
mod prediction_tool;
mod records;
pub(crate) mod recovery;
#[cfg(debug_assertions)]
mod reload;
mod review_layout;
mod rules_notice;
mod rules_window;
mod steps;
mod types;
mod unsaved;
mod variant;
mod variant_state;
mod watchers;
mod widgets;

#[cfg(debug_assertions)]
pub(crate) use case_io::read_case_file;
pub(crate) use panels::chart_sketch;

use steps::{CaseFacts, Step};
use types::*;

use variant_state::VariantState;

use classivar_core::carry::open_notes;
use describe::{
    describe_clingen, describe_g2p, describe_panelapp, discouraged_row_note, plural, rules_about_text, rules_tag,
    scale_for, tiers_are_ranged,
};
use evidence::{carry_forward, to_applied};
use file_io::{default_save_folder, suggested_file_name, write_case};
use watchers::{repaint_on_change, watch_close, watch_gene_box, watch_keys, watch_record_name};
use widgets::{class_badge, notice};

pub struct Workbench {
    rules: &'static RuleSet,
    mode: Mode,
    /// The curator's own evidence, today.
    today: Evidence,
    review: classivar_core::case::CaseReview,
    investigation: investigation::Investigation,
    /// The open step of the guided review; `None` shows the free list.
    guided: Option<usize>,
    /// Whether the optional variant-context fact questions are expanded in guided review.
    facts_open: bool,
    /// Helper proposals the curator set aside to keep a contradicting applied criterion.
    kept: std::collections::BTreeSet<String>,
    records: Vec<Record>,
    /// Which evidence set the criteria list is editing.
    editing: Editing,
    /// The kind of evidence whose tab is open in the criteria list; `None` opens the first.
    category: Option<Category>,
    welcome: bool,
    /// The text boxes of the case form and the reason prompt.
    boxes: Boxes,
    /// Scroll and focus handles the keyboard paths use.
    handles: Handles,
    /// What the picture remembers between draws.
    stage: StageMemory,
    /// Which of the five steps the page shows (see `steps.rs`).
    step: Step,
    review_layout: review_layout::ReviewLayout,
    /// The earlier report compared with today, as the curator chose it (saved in the case).
    latest_choice: Option<usize>,
    comparison: bool,
    inspected: Option<String>,
    /// The criterion under the pointer on the dial, the column or the track, for its hover card.
    /// Dropped when the picture, the tab or the mode changes.
    hovered: Option<String>,
    preview: bool,
    /// The picture that explains the class: a dial, a column or a track.
    picture: crate::settings::Picture,
    /// A strength being raised by hand, waiting for its reason.
    raising: Option<Raise>,
    /// The evidence helpers: which are open, and what is typed in them.
    helpers: Helpers,
    gene: GeneChecks,
    /// The variant check, the identity and the condition of the case.
    variant: VariantState,
    /// Why the gene box was not checked (empty or not a symbol), shown under the row.
    gene_error: Option<String>,
    /// The gene this case is about: the last one checked.
    case_gene: String,
    /// Whether the four source cards are shown. They are tall, so the curator can hide them.
    gene_cards_open: bool,
    /// Whose condition the open gene sources are choosing: the case's (today) or an earlier report's.
    sources_for: Editing,
    /// The class pointed at on the opening screen's preview, marked in the picture with its points.
    pointed_zone: Option<Class>,
    /// The curator chose to type the condition instead of picking it from the gene sources.
    typing_condition: bool,
    /// A gene taken from the checked variant, written into the gene box on the next draw (that needs the window).
    pending_gene_box: Option<String>,
    /// The criterion whose page ("More": what it means, its strengths, what to check) fills the right panel.
    about: Option<String>,
    /// The criterion whose strength guide fills the right panel, waiting for an answer.
    guide_open: Option<String>,
    /// The gene-level answer chosen in the open guide (its first step).
    guide_gene_level: Option<String>,
    /// The situation chosen in the open guide. Nothing is applied until the curator presses Apply.
    guide_pick: Option<String>,
    gene_link: GeneDecision,
    /// Confirm modal state: `None` when no question is waiting.
    confirm: Option<Confirm>,
    /// The result of the last save or open, shown until the curator dismisses it.
    file_status: Option<Status>,
    /// The case as last saved or opened, to tell whether it has changed since (see `unsaved.rs`).
    saved_case: Option<CaseFile>,
    /// The rules the case was saved with, until it is saved again (see `rules_notice.rs`).
    opened_rules: Option<RuleSetRef>,
    /// The copy of unsaved work that survives a crash (see `recovery.rs`).
    recovery: recovery::Recovery,
    /// The next number for a new record, so removing one cannot create two "Record 2"s.
    next_record: u32,
    /// Counts lookups, so a slow old answer cannot replace a newer one.
    lookup_id: u64,
    #[cfg(debug_assertions)]
    _dev_watch: Option<Task<()>>,
    _lookup_tasks: Vec<Task<()>>,
    _file_task: Option<Task<()>>,
    _subscriptions: Vec<Subscription>,
}

impl Workbench {
    pub fn new(rules: &'static RuleSet, window: &mut Window, cx: &mut Context<Self>) -> Self {
        crate::settings::initialize(cx);
        let mut subscriptions = vec![cx.observe_global::<crate::settings::Appearance>(|this, cx| {
            this.picture = crate::settings::current(cx).picture;
            this.hovered = None;
            cx.notify();
        })];
        let boxes = Boxes::new(&mut subscriptions, window, cx);
        subscriptions.push(watch_keys(cx));
        watch_close(window, cx);
        let helpers = Helpers::new(rules, &mut subscriptions, window, cx);
        Self {
            rules,
            mode: Mode::NewVariant,
            today: Evidence::new(),
            review: Default::default(),
            investigation: Default::default(),
            guided: None,
            facts_open: false,
            kept: Default::default(),
            records: Vec::new(),
            editing: Editing::Today,
            category: None,
            welcome: true,
            boxes,
            handles: Handles::new(cx),
            stage: StageMemory::new(),
            step: Step::Variant,
            review_layout: Default::default(),
            latest_choice: None,
            comparison: false,
            inspected: None,
            hovered: None,
            preview: false,
            picture: crate::settings::current(cx).picture,
            raising: None,
            helpers,
            gene: GeneChecks::idle(),
            variant: VariantState::new(&mut subscriptions, window, cx),
            gene_error: None,
            case_gene: String::new(),
            gene_cards_open: false,
            sources_for: Editing::Today,
            pointed_zone: None,
            typing_condition: false,
            pending_gene_box: None,
            about: None,
            guide_open: None,
            guide_gene_level: None,
            guide_pick: None,
            gene_link: GeneDecision::NotDecided,
            confirm: None,
            file_status: None,
            saved_case: None,
            opened_rules: None,
            recovery: recovery::Recovery::start(cx),
            next_record: 1,
            lookup_id: 0,
            #[cfg(debug_assertions)]
            _dev_watch: None,
            _lookup_tasks: Vec::new(),
            _file_task: None,
            _subscriptions: subscriptions,
        }
    }
}

/// The rule status shown in Settings is the same one used beside classifications.
pub(crate) fn settings_rules_tag(rules: &RuleSet) -> String {
    rules_tag(rules)
}

#[cfg(test)]
mod tests {
    // Explicit imports on purpose: `use super::*` would also bring in GPUI's own
    // `#[test]` macro (through `gpui_kit::*`), which replaces Rust's.
    use classivar_core::{Applied, RuleSet, Strength};

    use super::{Choice, MAX_REASON_CHARS};

    #[test]
    fn a_reason_the_helpers_build_is_always_short_enough_for_the_engine() {
        // The helpers build their reasons out of rule-file text, which has no
        // length limit of its own. A reason over the limit makes the whole
        // evidence unscorable, so it is cut here.
        let choice = Choice::with_reason(Strength::Supporting, "x".repeat(2000));
        let reason = choice.reason.expect("the choice carries a reason");
        assert!(reason.chars().count() <= MAX_REASON_CHARS, "{}", reason.chars().count());
        assert!(reason.ends_with("..."), "the cut is marked");
        // The engine must accept what the screen builds.
        let applied = Applied::new("PM2", Strength::Supporting).with_reason(reason);
        let rules = RuleSet::builtin().expect("the built-in rules are valid");
        assert!(rules.assess(&[applied]).is_ok());
    }

    #[test]
    fn a_reason_within_the_limit_is_kept_whole() {
        let reason = "a founder population".to_string();
        assert_eq!(Choice::with_reason(Strength::Supporting, reason.clone()).reason, Some(reason));
    }
}
