//! The recovery copy: what is written, when it is deleted, and how a copy that a
//! crash left behind is offered. Each test uses its own folder.

use std::path::{Path, PathBuf};
use std::time::Duration;

use classivar_core::{RuleSet, Strength};
use gpui::{Entity, TestAppContext, VisualTestContext};
use gpui_kit::{AppContext, BorrowAppContext, component::ThemeMode};

use super::window::{draw, open};
use crate::settings::{Appearance, RecoveryCopy};
use crate::status::{Status, Tone};
use crate::view::{Choice, Confirm, Workbench, case_io::read_case_file, recovery};

/// An empty folder that is deleted when the test ends.
struct Folder(PathBuf);

impl Folder {
    fn new(tag: &str) -> Self {
        let path = std::env::temp_dir().join(format!("classivar-recovery-{}-{tag}", std::process::id()));
        std::fs::remove_dir_all(&path).ok();
        std::fs::create_dir_all(&path).expect("the temp folder is writable");
        Self(path)
    }

    fn copy(&self, number: u32) -> PathBuf {
        self.0.join(format!("recovery-{number}.classivar.json"))
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        std::fs::remove_dir_all(&self.0).ok();
    }
}

fn start<'a>(
    folder: &Folder,
    choice: RecoveryCopy,
    cx: &'a mut TestAppContext,
) -> (Entity<Workbench>, &'a mut VisualTestContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    cx.update(|_, cx| {
        cx.update_global::<Appearance, _>(|state, _| {
            state.storage = Some(folder.0.join("settings.txt"));
            state.preferences.recovery = choice;
        });
        recovery::claim(cx).ok();
    });
    (workbench, cx)
}

fn choose(choice: RecoveryCopy, cx: &mut VisualTestContext) {
    cx.update(|_, cx| cx.update_global::<Appearance, _>(|state, _| state.preferences.recovery = choice));
    cx.run_until_parked();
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

/// The criteria in a copy on disk.
fn copied(path: &Path) -> Vec<String> {
    let rules = RuleSet::builtin().expect("the built-in rules are valid");
    read_case_file(path, rules).expect("the copy opens").today.into_iter().map(|a| a.code).collect()
}

/// A copy holding PM2, as a crashed run leaves it.
fn leave_copy(path: &Path, cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    apply(&workbench, "PM2", cx);
    let text = workbench.read_with(cx, |this, cx| this.case_file(cx).to_json());
    std::fs::write(path, text).expect("the copy is written");
    // This window stays open, so it must not hold unsaved work of its own.
    workbench.update_in(cx, |this, window, cx| this.clear_case(window, cx));
}

fn message(workbench: &Entity<Workbench>, cx: &VisualTestContext) -> String {
    workbench.read_with(cx, |this, _| this.file_status.as_ref().expect("a message").text.clone())
}

#[gpui::test]
fn nothing_is_written_unless_the_curator_turned_it_on(cx: &mut TestAppContext) {
    let folder = Folder::new("off");
    let (workbench, cx) = start(&folder, RecoveryCopy::Off, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert!(!folder.copy(1).exists());
}

#[gpui::test]
fn the_copy_follows_unsaved_work_and_a_finished_save_deletes_it_at_once(cx: &mut TestAppContext) {
    let folder = Folder::new("follows");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    wait(cx);
    assert!(!folder.copy(1).exists(), "an empty case needs no copy");
    for (code, expected) in [("PM2", vec!["PM2"]), ("PP3", vec!["PM2", "PP3"])] {
        apply(&workbench, code, cx);
        wait(cx);
        assert_eq!(copied(&folder.copy(1)), expected);
    }
    let save = |status: Status, cx: &mut VisualTestContext| {
        workbench.update(cx, |this, cx| {
            let case = this.case_file(cx);
            this.finish_save(Some(status), case, cx);
        });
    };
    save(Status::attention("Could not save."), cx);
    assert!(folder.copy(1).exists(), "a failed save keeps the copy");
    save(Status::done("Saved."), cx);
    assert!(!folder.copy(1).exists());
}

#[gpui::test]
fn turning_it_off_clearing_or_opening_another_case_deletes_the_copy_at_once(cx: &mut TestAppContext) {
    let folder = Folder::new("discard");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    let write = |cx: &mut VisualTestContext| {
        apply(&workbench, "PM2", cx);
        wait(cx);
        assert!(folder.copy(1).exists());
    };
    write(cx);
    choose(RecoveryCopy::Off, cx);
    assert!(!folder.copy(1).exists(), "turned off");
    choose(RecoveryCopy::On, cx);
    write(cx);
    let case = workbench.read_with(cx, |this, cx| this.case_file(cx));
    workbench.update_in(cx, |this, window, cx| this.clear_case(window, cx));
    assert!(!folder.copy(1).exists(), "cleared");
    write(cx);
    workbench.update_in(cx, |this, window, cx| this.apply_case(case, window, cx));
    assert!(!folder.copy(1).exists(), "another case opened");
}

#[gpui::test]
fn closing_on_purpose_deletes_the_copy(cx: &mut TestAppContext) {
    let folder = Folder::new("closed");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert!(!cx.simulate_close(), "unsaved work is asked about first");
    assert!(folder.copy(1).exists(), "the copy stays until the answer");
    workbench.update_in(cx, |this, window, cx| this.apply_confirm(window, cx));
    assert!(!folder.copy(1).exists());
}

#[gpui::test]
fn each_window_keeps_its_own_copy(cx: &mut TestAppContext) {
    let folder = Folder::new("windows");
    let (first, cx) = start(&folder, RecoveryCopy::On, cx);
    let (_, second) = cx
        .update(|_, cx| {
            let rules = RuleSet::builtin().expect("the built-in rules are valid");
            gpui_kit::open_window(Default::default(), cx, |window, cx| cx.new(|cx| Workbench::new(rules, window, cx)))
        })
        .expect("the window opens");
    apply(&first, "PM2", cx);
    wait(cx);
    apply(&second, "PP3", cx);
    wait(cx);
    assert_eq!((copied(&folder.copy(1)), copied(&folder.copy(2))), (vec!["PM2".into()], vec!["PP3".into()]));
    first.update_in(cx, |this, window, cx| this.clear_case(window, cx));
    assert!(!folder.copy(1).exists());
    assert_eq!(copied(&folder.copy(2)), ["PP3"], "the other window's copy stays");
}

#[gpui::test]
fn a_copy_left_behind_can_be_restored_and_new_work_never_replaces_it(cx: &mut TestAppContext) {
    let folder = Folder::new("restore");
    leave_copy(&folder.copy(1), cx);
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_some(), "the opening screen offers the copy");

    apply(&workbench, "PP3", cx);
    wait(cx);
    draw(cx);
    assert_eq!(copied(&folder.copy(1)), ["PM2"]);
    assert_eq!(copied(&folder.copy(2)), ["PP3"], "new work is protected in the meantime");
    assert!(cx.debug_bounds("recovery-banner").is_some(), "the case screen offers it too");

    workbench.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    assert!(workbench.read_with(cx, |this, _| matches!(this.confirm, Some(Confirm::RestoreCopy(..)))));
    draw(cx);
    workbench.update_in(cx, |this, window, cx| this.apply_confirm(window, cx));
    workbench.read_with(cx, |this, _| assert_eq!(this.today.keys().collect::<Vec<_>>(), ["PM2"]));
    assert!(message(&workbench, cx).starts_with("Restored from the recovery copy, not saved to a file yet."));
    assert!(folder.copy(1).exists() && !folder.copy(2).exists(), "the copy stays until the case is saved");
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_none());
    assert!(!cx.simulate_close(), "a restored case is unsaved work");
}

#[gpui::test]
fn a_restored_case_scores_like_the_same_file_opened_by_hand(cx: &mut TestAppContext) {
    let folder = Folder::new("score");
    leave_copy(&folder.copy(1), cx);
    let rules = RuleSet::builtin().expect("the built-in rules are valid");
    let case = read_case_file(&folder.copy(1), rules).expect("the copy opens");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    workbench.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    let restored = workbench.read_with(cx, |this, cx| this.case_file(cx));
    workbench.update_in(cx, |this, window, cx| this.apply_case(case, window, cx));
    assert_eq!(restored, workbench.read_with(cx, |this, cx| this.case_file(cx)));
}

#[gpui::test]
fn a_copy_left_behind_can_be_deleted_also_when_the_setting_is_off(cx: &mut TestAppContext) {
    let folder = Folder::new("delete");
    leave_copy(&folder.copy(1), cx);
    std::fs::write(folder.0.join("recovery-1.classivar.json.tmp"), "{ half a case").expect("written");
    let (workbench, cx) = start(&folder, RecoveryCopy::Off, cx);
    assert!(!folder.0.join("recovery-1.classivar.json.tmp").exists(), "a half-written file is not kept");
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_some());
    workbench.update(cx, |this, cx| this.delete_left_copy(cx));
    assert!(!folder.copy(1).exists());
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_none());
}

#[gpui::test]
fn a_damaged_copy_is_reported_and_stays(cx: &mut TestAppContext) {
    let folder = Folder::new("damaged");
    std::fs::write(folder.copy(1), "{ not a case").expect("the copy is written");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    workbench.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    assert!(message(&workbench, cx).starts_with("The recovery copy could not be opened"));
    draw(cx);
    assert!(folder.copy(1).exists() && cx.debug_bounds("recovery-banner").is_some());
}

#[gpui::test]
fn a_second_running_program_says_that_it_keeps_no_copy(cx: &mut TestAppContext) {
    let folder = Folder::new("second");
    leave_copy(&folder.copy(1), cx);
    let other = std::fs::File::create(folder.0.join("recovery.lock")).expect("the lock file");
    other.try_lock().expect("the other program has the lock");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_none(), "the copy belongs to the program that still runs");
    apply(&workbench, "PP3", cx);
    wait(cx);
    assert!(message(&workbench, cx).contains("another running ClassiVAR"));
    assert_eq!(copied(&folder.copy(1)), ["PM2"]);
    // The other program ends: its copy is offered, and this work is copied too.
    drop(other);
    wait(cx);
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_some());
    assert_eq!(copied(&folder.copy(2)), ["PP3"]);
}

#[gpui::test]
fn a_problem_is_told_once_and_never_hides_another_message(cx: &mut TestAppContext) {
    let folder = Folder::new("blocked");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    // A folder where the temporary file should go makes the write fail.
    std::fs::create_dir(folder.0.join("recovery-1.classivar.json.tmp")).expect("the blocking folder");
    workbench.update(cx, |this, _| this.file_status = Some(Status::attention("Could not save.")));
    apply(&workbench, "PM2", cx);
    wait(cx);
    assert_eq!(message(&workbench, cx), "Could not save.");
    workbench.update(cx, |this, _| this.file_status = None);
    wait(cx);
    assert!(message(&workbench, cx).starts_with("The recovery copy could not be written"));
    assert!(workbench.read_with(cx, |this, _| this.file_status.as_ref().is_some_and(|s| s.tone == Tone::Attention)));
    workbench.update(cx, |this, _| this.file_status = None);
    wait(cx);
    assert!(workbench.read_with(cx, |this, _| this.file_status.is_none()));
}

#[cfg(windows)]
#[gpui::test]
fn a_copy_that_cannot_be_deleted_is_reported_and_tried_again(cx: &mut TestAppContext) {
    use std::os::windows::fs::OpenOptionsExt;
    let folder = Folder::new("held");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    let held = std::fs::File::options().read(true).share_mode(0).open(folder.copy(1)).expect("the file is held");
    choose(RecoveryCopy::Off, cx);
    assert!(message(&workbench, cx).contains("could not be deleted"));
    drop(held);
    wait(cx);
    assert!(!folder.copy(1).exists());
}
