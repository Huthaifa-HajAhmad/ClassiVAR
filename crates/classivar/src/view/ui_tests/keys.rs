//! Keyboard tests in GPUI's headless test platform: a real Tab or Enter key is
//! sent to the real window and the tests read which element holds the focus and
//! what changed. Nothing appears on screen and no real keyboard is used.
//!
//! The window is opened the way `main` opens it, so the toolkit's root (which
//! turns Tab into a focus move) is part of what is tested.

use gpui::{
    Entity, FocusHandle, KeyDownEvent, KeyUpEvent, Keystroke, Modifiers, TestAppContext, VisualTestContext, point, px,
    size,
};
use gpui_kit::Focusable;
use gpui_kit::component::ThemeMode;

use super::window::{draw, open};
use classivar_core::Strength;

use crate::view::{Choice, Confirm, Editing, Step, Workbench};

/// A window past the opening screen, where the editor and its text boxes are.
fn open_editor(cx: &mut TestAppContext) -> (Entity<Workbench>, &mut VisualTestContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    workbench.update_in(cx, |this, _, _| this.welcome = false);
    draw(cx);
    (workbench, cx)
}

/// Press a key, then draw, as a real session does between key presses.
pub(super) fn press(cx: &mut VisualTestContext, keys: &str) {
    cx.simulate_keystrokes(keys);
    draw(cx);
}

/// Press and release Enter, as a keyboard does: a button answers on the release.
pub(super) fn press_enter(cx: &mut VisualTestContext) {
    let keystroke = Keystroke::parse("enter").expect("enter is a key");
    cx.simulate_event(KeyDownEvent { keystroke: keystroke.clone(), is_held: false, prefer_character_input: false });
    cx.simulate_event(KeyUpEvent { keystroke });
    draw(cx);
}

pub(super) fn focused(cx: &mut VisualTestContext) -> Option<FocusHandle> {
    cx.update(|window, cx| window.focused(cx))
}

fn question_window(workbench: &Entity<Workbench>, cx: &mut VisualTestContext) -> FocusHandle {
    workbench.read_with(cx, |this, _| this.handles.confirm_focus.clone())
}

fn question_holds_focus(question: &FocusHandle, cx: &mut VisualTestContext) -> bool {
    cx.update(|window, cx| question.contains_focused(window, cx))
}

/// Apply one criterion, open the "clear today's evidence" question and draw it.
fn ask_to_clear_today(workbench: &Entity<Workbench>, cx: &mut VisualTestContext) -> FocusHandle {
    workbench.update_in(cx, |this, _, _| {
        this.today.insert("PM2".into(), Choice::new(Strength::Supporting));
        this.ask(Confirm::Clear(Editing::Today));
    });
    draw(cx);
    question_window(workbench, cx)
}

#[gpui::test]
fn tab_and_shift_tab_stay_inside_a_question_and_reach_both_answers(cx: &mut TestAppContext) {
    let (workbench, cx) = open_editor(cx);
    let question = ask_to_clear_today(&workbench, cx);
    assert!(question_holds_focus(&question, cx), "a question takes the keyboard when it opens");

    let mut reached: Vec<FocusHandle> = Vec::new();
    for key in ["tab", "tab", "tab", "tab", "shift-tab", "shift-tab", "shift-tab"] {
        press(cx, key);
        assert!(question_holds_focus(&question, cx), "{key} left the question for the page behind it");
        let now = focused(cx).expect("something inside the question holds the focus");
        if now != question && !reached.contains(&now) {
            reached.push(now);
        }
    }
    assert_eq!(reached.len(), 2, "Tab reaches exactly the two answers, Cancel and Yes");
}

#[gpui::test]
fn the_keyboard_alone_can_cancel_or_confirm_a_question(cx: &mut TestAppContext) {
    let (workbench, cx) = open_editor(cx);

    ask_to_clear_today(&workbench, cx);
    press(cx, "tab"); // Cancel is the first answer
    press_enter(cx);
    assert!(
        workbench.read_with(cx, |this, _| this.confirm.is_none() && !this.today.is_empty()),
        "Enter on Cancel closes it"
    );

    ask_to_clear_today(&workbench, cx);
    press(cx, "tab");
    press(cx, "tab"); // "Yes, continue" is the second
    press_enter(cx);
    assert!(
        workbench.read_with(cx, |this, _| this.confirm.is_none() && this.today.is_empty()),
        "Enter on Yes answers it"
    );
}

#[gpui::test]
fn tab_starts_from_a_fresh_window_and_from_after_a_question_closes(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    draw(cx);
    press(cx, "tab");
    assert!(focused(cx).is_some(), "the first Tab in a fresh window must land on a control");

    ask_to_clear_today(&workbench, cx);
    press(cx, "escape");
    assert!(workbench.read_with(cx, |this, _| this.confirm.is_none()));
    press(cx, "tab");
    assert!(focused(cx).is_some(), "Tab must still work after a question is answered");
}

/// Every focus stop Tab reaches on the current page, in order, until it comes round again.
fn tab_stops(cx: &mut VisualTestContext) -> Vec<FocusHandle> {
    let mut stops: Vec<FocusHandle> = Vec::new();
    for _ in 0..600 {
        press(cx, "tab");
        let Some(now) = focused(cx) else { break };
        if stops.contains(&now) {
            break;
        }
        stops.push(now);
    }
    stops
}

#[gpui::test]
fn the_tab_order_reaches_both_text_boxes_and_a_stop_for_every_criterion(cx: &mut TestAppContext) {
    use crate::view::Step;
    let (workbench, cx) = open_editor(cx);
    let (variant, gene, criteria) = workbench.read_with(cx, |this, app| {
        (
            this.boxes.variant.read(app).focus_handle(app),
            this.boxes.gene.read(app).focus_handle(app),
            this.rules.criteria.len(),
        )
    });
    assert!(tab_stops(cx).contains(&variant), "the variant box is in the Tab order of the Variant step");
    workbench.update_in(cx, |this, _, _| this.go_to(Step::Condition));
    assert!(tab_stops(cx).contains(&gene), "the gene box is in the Tab order of the Condition step");
    workbench.update_in(cx, |this, _, _| this.go_to(Step::Criteria));
    let stops = tab_stops(cx).len();
    assert!(stops >= criteria, "{stops} stops for {criteria} criteria");
}

#[gpui::test]
fn a_question_opened_while_a_page_control_has_the_focus_takes_it(cx: &mut TestAppContext) {
    let (workbench, cx) = open_editor(cx);
    draw(cx);
    press(cx, "tab");
    press(cx, "tab");
    let page_control = focused(cx).expect("the page's second control has the focus");

    let question = ask_to_clear_today(&workbench, cx);
    assert_ne!(focused(cx), Some(page_control), "the control behind the question must lose the focus");
    assert!(question_holds_focus(&question, cx));
}

#[gpui::test]
fn escape_cancels_a_question_even_while_an_answer_has_the_focus(cx: &mut TestAppContext) {
    let (workbench, cx) = open_editor(cx);
    ask_to_clear_today(&workbench, cx);
    press(cx, "tab");
    press(cx, "tab"); // on "Yes, continue"
    press(cx, "escape");
    assert!(workbench.read_with(cx, |this, _| this.confirm.is_none() && !this.today.is_empty()), "Escape means Cancel");
}

/// A narrow window shows the list or the result, never both. Page Down must move the one on
/// the screen, also after the result was drawn in the same place before.
#[gpui::test]
fn page_down_scrolls_the_criteria_after_the_result_was_shown_in_a_narrow_window(cx: &mut TestAppContext) {
    let (workbench, cx) = open_editor(cx);
    cx.simulate_resize(size(px(960.), px(600.)));
    for step in [Step::Result, Step::Criteria] {
        workbench.update_in(cx, |this, _, _| this.go_to(step));
        draw(cx);
    }
    cx.simulate_mouse_move(point(px(480.), px(420.)), None, Modifiers::default());
    press(cx, "pagedown");
    workbench.read_with(cx, |this, _| {
        assert!(this.handles.criteria_scroll.offset().y < px(0.), "the visible list moves");
        assert_eq!(this.handles.result_scroll.offset().y, px(0.), "the hidden result stays");
    });
}
