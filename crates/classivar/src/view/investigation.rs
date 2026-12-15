//! Editing a finding never changes either assessment.
use super::*;
use classivar_core::case::{MAX_OBSERVATION_CHARS, MAX_OBSERVATIONS, Observation};

mod public;
pub(super) use public::Provider;

#[derive(Default)]
pub(super) struct Investigation {
    pub searches: std::collections::BTreeMap<Provider, public::Search>,
    pub editor: Option<Editor>,
    pub report: Option<usize>,
    pub compare: Option<usize>,
}

pub(super) struct Editor {
    pub index: usize,
    pub inputs: Vec<Entity<InputState>>,
    pub removing: bool,
    _subscriptions: Vec<Subscription>,
}

impl Workbench {
    /// Close the observation editor. An observation left empty is dropped. The public
    /// lookups and the open report stay, so coming back to Evidence shows them again.
    pub(super) fn leave_investigation(&mut self) {
        if let Some(editor) = self.investigation.editor.take()
            && self.review.observations[editor.index] == Observation::default()
        {
            self.review.observations.remove(editor.index);
        }
    }

    pub(super) fn investigate(&mut self) {
        self.go_to(Step::Evidence);
        self.investigation.report = match self.editing {
            Editing::Record(i) => Some(i),
            Editing::Today => self.selected_latest().or_else(|| (!self.records.is_empty()).then_some(0)),
        };
        // A report is never compared with itself.
        if self.investigation.compare == self.investigation.report {
            self.investigation.compare = None;
        }
    }

    /// Show lab report `index` on the Evidence page. Reading is not editing: whose
    /// evidence the criteria change stays as it was ("Reconstruct criteria" changes it).
    pub(super) fn read_report(&mut self, index: usize) {
        self.investigation.report = Some(index);
        self.investigation.compare = None;
    }

    pub(super) fn add_observation(
        &mut self,
        report: Option<usize>,
        code: Option<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let source = report
            .map(|i| {
                let record = &self.records[i];
                record
                    .source
                    .as_ref()
                    .map_or_else(|| format!("{} · {}", record.label, record.year), |s| s.accession.clone())
            })
            .unwrap_or_default();
        let item = Observation { source, report, codes: code.into_iter().collect(), ..Default::default() };
        self.begin_observation(item, window, cx);
    }

    pub(super) fn begin_observation(&mut self, item: Observation, window: &mut Window, cx: &mut Context<Self>) {
        let index = self.review.observations.len();
        if index < MAX_OBSERVATIONS {
            self.review.observations.push(item);
            self.edit_observation(index, window, cx);
        }
    }

    pub(super) fn edit_observation(&mut self, index: usize, window: &mut Window, cx: &mut Context<Self>) {
        let item = &self.review.observations[index];
        let mut inputs = Vec::new();
        let mut subscriptions = Vec::new();
        for (field, value) in [&item.source, &item.finding, &item.reason].into_iter().enumerate() {
            let input = cx.new(|cx| {
                let mut input = InputState::new(window, cx).validate(|s, _| s.chars().count() <= MAX_OBSERVATION_CHARS);
                input.set_value(value.clone(), window, cx);
                input
            });
            subscriptions.push(cx.subscribe_in(&input, window, move |this, input, event: &InputEvent, _, cx| {
                if matches!(event, InputEvent::Change) {
                    let item = &mut this.review.observations[index];
                    let value = input.read(cx).value().to_string();
                    if field < 2 {
                        item.verified = false;
                    }
                    match field {
                        0 => item.source = value,
                        1 => item.finding = value,
                        _ => item.reason = value,
                    }
                    cx.notify();
                }
            }));
            inputs.push(input);
        }
        self.investigation.editor = Some(Editor { index, inputs, removing: false, _subscriptions: subscriptions });
    }
}
