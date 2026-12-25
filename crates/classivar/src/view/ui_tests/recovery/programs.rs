//! Several running programs that share the folder, and the rules a copy names.

use super::*;

/// Act as another running program: hold the lock of its number.
fn running(folder: &Folder, program: u32) -> std::fs::File {
    let lock = std::fs::File::create(folder.0.join(format!("recovery-{program}.lock"))).expect("the lock file");
    lock.try_lock().expect("nobody else has this number");
    lock
}

#[gpui::test]
fn a_second_running_program_keeps_its_own_copies(cx: &mut TestAppContext) {
    let folder = Folder::new("second");
    leave_copy(&folder.copy(1), cx);
    let _first = running(&folder, 1);
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_none(), "that copy belongs to the program that still runs");
    apply(&workbench, "PP3", cx);
    wait(cx);
    let own = folder.0.join("recovery-2-1.classivar.json");
    assert_eq!((copied(&folder.copy(1)), copied(&own)), (vec!["PM2".into()], vec!["PP3".into()]));
    workbench.update_in(cx, |this, window, cx| this.clear_case(window, cx));
    assert!(folder.copy(1).exists() && !own.exists());
}

#[gpui::test]
fn copies_of_every_program_that_stopped_are_offered_one_after_the_other(cx: &mut TestAppContext) {
    let folder = Folder::new("stopped");
    let other = |name: &str| folder.0.join(name);
    leave_copy(&other("recovery-2-1.classivar.json"), cx);
    leave_copy(&other("recovery-3-1.classivar.json"), cx);
    leave_copy(&other("recovery-4-1.classivar.json"), cx);
    let _third = running(&folder, 3);
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    for _ in 0..2 {
        draw(cx);
        assert!(cx.debug_bounds("recovery-banner").is_some());
        workbench.update(cx, |this, cx| this.delete_left_copy(cx));
    }
    draw(cx);
    assert!(cx.debug_bounds("recovery-banner").is_none());
    let left = [2, 3, 4].map(|program| other(&format!("recovery-{program}-1.classivar.json")).exists());
    assert_eq!(left, [false, true, false], "program 3 still runs");
}

#[gpui::test]
fn a_copy_names_the_rules_the_case_was_saved_with(cx: &mut TestAppContext) {
    let folder = Folder::new("rules");
    let (workbench, cx) = start(&folder, RecoveryCopy::On, cx);
    let mut older = workbench.read_with(cx, |this, cx| this.case_file(cx));
    older.rule_set.version = "0.1.0".into();
    workbench.update_in(cx, |this, window, cx| this.apply_case(older, window, cx));
    apply(&workbench, "PM2", cx);
    wait(cx);
    let rules = RuleSet::builtin().expect("the built-in rules are valid");
    let copy = read_case_file(&folder.copy(1), rules).expect("the copy opens");
    assert_eq!(copy.rule_set.version, "0.1.0");
}
