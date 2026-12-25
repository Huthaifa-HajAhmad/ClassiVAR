//! Two windows that want the same copy, files that cannot be deleted, and a restored
//! case while the setting is off.

use super::*;

#[gpui::test]
fn only_one_window_can_restore_a_copy(cx: &mut TestAppContext) {
    let folder = Folder::new("both");
    leave_copy(&folder.copy(1), cx);
    let (first, cx) = start(&folder, RecoveryCopy::On, cx);
    let second = second_window(cx);
    apply(&first, "PP3", cx);
    first.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    // While the question waits in the first window, the second restores the copy.
    second.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    first.update_in(cx, |this, window, cx| this.apply_confirm(window, cx));
    assert!(message(&first, cx).contains("already restored or deleted in another window"));
    first.read_with(cx, |this, _| assert_eq!(this.today.keys().collect::<Vec<_>>(), ["PP3"], "its work stays"));
    wait(cx);
    assert_eq!((copied(&folder.copy(1)), copied(&folder.copy(2))), (vec!["PM2".into()], vec!["PP3".into()]));
}

#[gpui::test]
fn a_restored_case_keeps_its_copy_until_it_is_saved_also_when_the_setting_is_off(cx: &mut TestAppContext) {
    let folder = Folder::new("restored-off");
    leave_copy(&folder.copy(1), cx);
    let (workbench, cx) = start(&folder, RecoveryCopy::Off, cx);
    workbench.update_in(cx, |this, window, cx| this.restore_copy(window, cx));
    apply(&workbench, "PP3", cx);
    wait(cx);
    assert_eq!(copied(&folder.copy(1)), ["PM2", "PP3"]);
    workbench.update(cx, |this, cx| {
        let case = this.case_file(cx);
        this.finish_save(Some(Status::done("Saved.")), case, cx);
    });
    assert!(!folder.copy(1).exists());
    apply(&workbench, "PS1", cx);
    wait(cx);
    assert!(!folder.copy(1).exists(), "later work follows the setting again");
}

#[gpui::test]
fn a_temporary_file_that_cannot_be_deleted_does_not_hide_the_copies(cx: &mut TestAppContext) {
    let folder = Folder::new("stuck");
    leave_copy(&folder.copy(1), cx);
    // A folder with the name of a temporary file cannot be deleted as a file.
    std::fs::create_dir(folder.0.join("recovery-1-7.classivar.json.tmp")).expect("the folder");
    let (_, cx) = start(&folder, RecoveryCopy::On, cx);
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_some());
}

/// Keep a file open so that Windows refuses to delete it.
#[cfg(windows)]
fn hold(path: &Path) -> std::fs::File {
    use std::os::windows::fs::OpenOptionsExt;
    std::fs::File::options().read(true).share_mode(0).open(path).expect("the file is held")
}

#[cfg(windows)]
#[gpui::test]
fn a_copy_that_cannot_be_deleted_is_reported_and_tried_again(cx: &mut TestAppContext) {
    let folder = Folder::new("held");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    apply(&workbench, "PM2", cx);
    wait(cx);
    let held = hold(&folder.copy(1));
    workbench.update_in(cx, |this, window, cx| this.clear_case(window, cx));
    wait(cx);
    assert!(message(&workbench, cx).contains("could not be deleted"));
    drop(held);
    wait(cx);
    assert!(!folder.copy(1).exists());
}

#[cfg(windows)]
#[gpui::test]
fn restoring_another_copy_does_not_forget_one_that_could_not_be_deleted(cx: &mut TestAppContext) {
    let folder = Folder::new("two");
    leave_copy(&folder.copy(1), cx);
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    apply(&workbench, "PP3", cx);
    wait(cx);
    let held = hold(&folder.copy(2));
    workbench.update_in(cx, |this, window, cx| {
        this.restore_copy(window, cx);
        this.apply_confirm(window, cx);
    });
    assert!(folder.copy(2).exists());
    drop(held);
    wait(cx);
    assert!(!folder.copy(2).exists(), "the old copy is deleted later");
    assert_eq!(copied(&folder.copy(1)), ["PM2"], "the restored copy stays");
}
