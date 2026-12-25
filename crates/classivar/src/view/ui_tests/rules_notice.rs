//! The notice about a case that was saved with other rules.

use gpui::TestAppContext;
use gpui_kit::component::ThemeMode;

use super::window::{draw, open};
use crate::status::Status;

#[gpui::test]
fn other_rules_stay_visible_until_the_case_is_saved_again(cx: &mut TestAppContext) {
    let (workbench, cx) = open(cx, ThemeMode::Light);
    let mut case = workbench.read_with(cx, |this, cx| this.case_file(cx));
    case.variant = "NM_000540.3:c.7300G>A".into();
    let mut older = case.clone();
    older.rule_set.version = "0.1.0".into();
    let mut shown_after = |case, action: &str| {
        workbench.update_in(cx, |this, window, cx| {
            this.apply_case(case, window, cx);
            this.file_status = None; // The curator dismissed the message about opening.
            match action {
                "save" => {
                    let written = this.case_file(cx);
                    this.finish_save(Some(Status::done("Saved.")), written, cx);
                }
                "failed save" => {
                    let case = this.case_file(cx);
                    this.finish_save(Some(Status::attention("Could not save.")), case, cx);
                }
                _ => {}
            }
        });
        draw(cx);
        cx.debug_bounds("rules-notice").is_some()
    };
    assert!(shown_after(older.clone(), "open"));
    assert!(shown_after(older.clone(), "failed save"));
    assert!(!shown_after(older, "save"));
    assert!(!shown_after(case, "open"), "a case saved with these rules needs no notice");
}
