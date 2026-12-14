//! The on-demand decision-impact section of the review summary. It stays closed until
//! asked, so the questions and their classes are only worked out when they are shown.
//!
//! The open or closed state is kept by the element itself (`use_keyed_state`), not in
//! the workbench, so this section adds no field to the screen's state.

use std::rc::Rc;

use classivar_core::{Applied, Criterion, RuleSet, TodayLimits};

use super::super::picture::status_pill;
use super::impact::{self, Effect, Hypothesis, ImpactQuestion};
use super::*;

/// Where a row's "Open" button goes: the criterion, and its guided step when the guided review has one.
pub(super) struct Target {
    code: String,
    step: Option<usize>,
}

type OpenQuestion = Rc<dyn Fn(&Target, &mut Window, &mut App)>;

/// The section as the review summary places it. It is built from the workbench state on each draw.
#[derive(IntoElement)]
pub(super) struct DecisionImpact {
    rules: &'static RuleSet,
    today: Vec<Applied>,
    limits: TodayLimits,
    questions: Vec<&'static Criterion>,
    open: OpenQuestion,
}

const NOTE: &str = "Hypothetical changes, one criterion at a time. Each row shows what could happen if the evidence met that strength.";

impl Workbench {
    pub(super) fn decision_impact(&self, cx: &mut Context<Self>) -> DecisionImpact {
        let questions = impact::open_questions(self.rules, |code| self.review_state(code));
        let open: OpenQuestion = Rc::new(cx.listener(|this, target: &Target, _, cx| {
            match target.step.filter(|_| this.editing == Editing::Today) {
                Some(index) => this.go_to_step(index),
                None => this.close_pages(),
            }
            this.about = Some(target.code.clone());
            cx.notify();
        }));
        DecisionImpact {
            rules: self.rules,
            today: to_applied(&self.today),
            limits: self.today_limits(),
            questions,
            open,
        }
    }
}

/// The guided step that asks about this criterion, if the rules have a guided order.
fn step_of(rules: &RuleSet, code: &str) -> Option<usize> {
    rules.path.as_ref()?.iter().position(|step| step.criteria.iter().any(|c| c == code))
}

impl RenderOnce for DecisionImpact {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let shown = window.use_keyed_state("decision-impact", cx, |_, _| false);
        let open = *shown.read(cx);
        let label = if open { "Hide decision impact" } else { "Show decision impact" };
        let toggle = Button::new("decision-impact-toggle").label(label).small().outline().on_click(move |_, _, cx| {
            shown.update(cx, |open, cx| {
                *open = !*open;
                cx.notify();
            });
        });
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(tagged("decision-impact-toggle".into(), toggle))
            .when(open, |section| section.child(self.body(cx)))
    }
}

impl DecisionImpact {
    fn body(&self, cx: &App) -> Div {
        let muted = cx.theme().muted_foreground;
        let Some(found) = impact::impacts(self.rules, &self.today, self.limits, &self.questions) else {
            return div()
                .child(caption(muted).child("A current classification is needed to compare possible changes."));
        };
        let heading = div()
            .flex()
            .flex_wrap()
            .items_center()
            .gap_2()
            .child(crate::look::eyebrow("Today's class", cx))
            .child(found.baseline.label())
            .child(status_pill(self.rules, cx));
        let questions: Vec<Div> = found.questions.iter().map(|question| self.question_row(question, cx)).collect();
        div()
            .flex()
            .flex_col()
            .gap_3()
            .child(heading)
            .child(caption(muted).child(NOTE))
            .when(questions.is_empty(), |body| {
                body.child(caption(muted).child("None of the tested questions changed or blocked the current result."))
            })
            .children(questions)
            .when(!found.untested.is_empty(), |body| {
                let names = found.untested.join(", ");
                body.child(
                    caption(muted).child(format!("{names} needs a guide answer before its effect can be tested.")),
                )
            })
    }

    fn question_row(&self, question: &ImpactQuestion, cx: &App) -> Div {
        let code = question.code.clone();
        let target = Target { step: step_of(self.rules, &code), code: code.clone() };
        let open = self.open.clone();
        let button = Button::new(SharedString::from(format!("decision-impact-open-{code}")))
            .label("Open")
            .accessibility_label(format!("Open {code}: {}", question.title))
            .small()
            .outline()
            .on_click(move |_, window, cx| open(&target, window, cx));
        let lines: Vec<Div> =
            question.hypotheses.iter().map(|hypothesis| self.hypothesis_line(hypothesis, cx)).collect();
        div()
            .flex()
            .flex_col()
            .gap_2()
            .py_3()
            .border_t_1()
            .border_color(cx.theme().border)
            .child(
                div()
                    .flex()
                    .items_start()
                    .gap_3()
                    .child(crate::look::figure(14., cx).w(px(55.)).child(code.clone()))
                    .child(
                        div().flex_1().min_w_0().child(question.title.clone()).child(
                            caption(cx.theme().muted_foreground)
                                .child(super::super::primer::direction_words(question.direction)),
                        ),
                    )
                    .child(tagged(format!("decision-impact-open-{code}"), button)),
            )
            .children(lines)
    }

    fn hypothesis_line(&self, hypothesis: &Hypothesis, cx: &App) -> Div {
        let what =
            format!("If {} ({}) →", hypothesis.strength.label(), super::super::point_axis::signed(hypothesis.points));
        let outcome = match &hypothesis.effect {
            Effect::Class(class) => {
                class_badge(*class, self.rules, "", cx.theme().border, cx.theme().is_dark()).into_any_element()
            }
            Effect::Withheld(reason) => {
                notice(format!("Class withheld. {reason}"), warning_fill(), warning_ink()).into_any_element()
            }
        };
        div()
            .flex()
            .flex_wrap()
            .items_center()
            .gap_2()
            .child(caption(cx.theme().muted_foreground).child(what))
            .child(outcome)
    }
}
