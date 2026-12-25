//! The recovery copy: what is written, when it is deleted, and how a copy that an
//! earlier run left behind is offered. Each test uses its own folder.

use std::path::{Path, PathBuf};
use std::time::Duration;

use classivar_core::{RuleSet, Strength};
use gpui::{Entity, TestAppContext, VisualTestContext};
use gpui_kit::{BorrowAppContext, component::ThemeMode};

use super::window::{draw, open};
use crate::settings::{Appearance, RecoveryCopy};
use crate::status::Tone;
use crate::view::{Choice, Confirm, Workbench, case_io::read_case_file, recovery};

/// A window whose preferences live in an empty folder, and the path of its recovery copy.
fn window<'a>(
    tag: &str,
    choice: RecoveryCopy,
    cx: &'a mut TestAppContext,
) -> (Entity<Workbench>, PathBuf, &'a mut VisualTestContext) {
    let folder = std::env::temp_dir().join(format!("classivar-recovery-{}-{tag}", std::process::id()));
    std::fs::remove_dir_all(&folder).ok();
    std::fs::create_dir_all(&folder).expect("the temp folder is writable");
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.update(|_, cx| {
        cx.update_global::<Appearance, _>(|state, _| {
            state.storage = Some(folder.join("settings.txt"));
            state.preferences.recovery = choice;
        });
    });
    (workbench, folder.join("recovery.classivar.json"), cx)
}

fn apply(workbench: &Entity<Workbench>, code: &str, cx: &mut VisualTestContext) {
    workbench.update(cx, |this, cx| {
        this.today.insert(code.into(), Choice::new(Strength::Supporting));
        cx.notify();
    });
}

fn wait(cx: &mut VisualTestContext) {
    cx.executor().advance_clock(Duration::from_secs(6));
    cx.run_until_parked();
}

/// The criteria in the copy on disk.
fn copied(path: &Path) -> Vec<String> {
    let rules = RuleSet::builtin().expect("the built-in rules are valid");
    read_case_file(path, rules).expect("the copy opens").today.into_iter().map(|a| a.code).collect()
}

/// A copy from an earlier run, holding PM2, found at start-up.
fn leave_copy(workbench: &Entity<Workbench>, path: &Path, cx: &mut VisualTestContext) {
    apply(workbench, "PM2", cx);
    let text = workbench.read_with(cx, |this, cx| this.case_file(cx).to_json());
    std::fs::write(path, text).expect("the copy is written");
    workbench.update_in(cx, |this, window, cx| this.clear_case(window, cx));
    cx.update(|_, cx| recovery::look_for_copy(cx));
}

#[gpui::test]
fn nothing_is_written_unless_the_curator_turned_it_on(cx: &mut TestAppContext) {
    assert_eq!(crate::settings::Preferences::default().recovery, RecoveryCopy::Off);
    let (workbench, path, cx) = window("off", RecoveryCopy::Off, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert!(!path.exists());
}

#[gpui::test]
fn the_copy_follows_unsaved_work_and_goes_away_with_a_save(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("follows", RecoveryCopy::On, cx);
    wait(cx);
    assert!(!path.exists(), "an empty case needs no copy");
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert_eq!(copied(&path), ["PM2"]);
    apply(&workbench, "PP3", cx);
    wait(cx);
    assert_eq!(copied(&path), ["PM2", "PP3"]);

    workbench.update(cx, |this, cx| {
        let case = this.case_file(cx);
        this.remember_saved(case);
    });
    wait(cx);
    assert!(!path.exists(), "a saved case needs no copy");
}

#[gpui::test]
fn turning_it_off_deletes_the_copy(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("turned-off", RecoveryCopy::On, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert!(path.exists());
    cx.update(|_, cx| {
        cx.update_global::<Appearance, _>(|state, _| state.preferences.recovery = RecoveryCopy::Off);
    });
    wait(cx);
    assert!(!path.exists());
}

#[gpui::test]
fn closing_on_purpose_deletes_the_copy(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("closed", RecoveryCopy::On, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert!(!cx.simulate_close(), "unsaved work is asked about first");
    assert!(path.exists(), "the copy stays until the answer");
    workbench.update_in(cx, |this, window, cx| this.apply_confirm(window, cx));
    assert!(!path.exists());
}

#[gpui::test]
fn a_copy_left_behind_is_never_overwritten_and_can_be_restored(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("restore", RecoveryCopy::On, cx);
    leave_copy(&workbench, &path, cx);
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_some(), "the opening screen offers the copy");

    apply(&workbench, "PP3", cx);
    wait(cx);
    draw(cx);
    assert_eq!(copied(&path), ["PM2"], "new work must not replace a copy nobody has looked at");
    assert!(cx.debug_bounds("recovery-banner").is_some(), "the case screen offers it too");

    workbench.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    assert!(workbench.read_with(cx, |this, _| matches!(this.confirm, Some(Confirm::RestoreCopy(_)))));
    draw(cx);
    workbench.update_in(cx, |this, window, cx| this.apply_confirm(window, cx));
    workbench.read_with(cx, |this, _| {
        assert_eq!(this.today.keys().collect::<Vec<_>>(), ["PM2"]);
        let status = this.file_status.as_ref().expect("a message");
        assert_eq!(status.tone, Tone::Attention);
        assert!(status.text.contains("not saved to a file yet"), "{}", status.text);
    });
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_none());
    assert!(!cx.simulate_close(), "a restored case is unsaved work");
}

#[gpui::test]
fn a_copy_left_behind_can_be_deleted(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("delete", RecoveryCopy::On, cx);
    leave_copy(&workbench, &path, cx);
    workbench.update(cx, |this, cx| this.delete_left_copy(cx));
    assert!(!path.exists());
    apply(&workbench, "PP3", cx);
    wait(cx);
    assert_eq!(copied(&path), ["PP3"], "new work is protected again");
}

#[gpui::test]
fn a_damaged_copy_is_reported_and_kept(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("damaged", RecoveryCopy::On, cx);
    std::fs::write(&path, "{ not a case").expect("the copy is written");
    cx.update(|_, cx| recovery::look_for_copy(cx));
    workbench.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    let text = workbench.read_with(cx, |this, _| this.file_status.as_ref().expect("a message").text.clone());
    assert!(text.starts_with("The recovery copy could not be opened"), "{text}");
    assert!(path.exists());
}

#[gpui::test]
fn a_copy_that_cannot_be_written_is_reported_once(cx: &mut TestAppContext) {
    let (workbench, path, cx) = window("blocked", RecoveryCopy::On, cx);
    // A folder where the temporary file should go makes the write fail.
    std::fs::create_dir(path.with_file_name("recovery.classivar.json.tmp")).expect("the blocking folder");
    apply(&workbench, "PM2", cx);
    wait(cx);
    let text = workbench.read_with(cx, |this, _| this.file_status.as_ref().expect("a message").text.clone());
    assert!(text.starts_with("The recovery copy could not be written"), "{text}");
    workbench.update(cx, |this, _| this.file_status = None);
    wait(cx);
    assert!(workbench.read_with(cx, |this, _| this.file_status.is_none()), "no second message for the same problem");
}
