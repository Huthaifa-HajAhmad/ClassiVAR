//! The recovery copy: unsaved work kept in one file, so a crash does not lose it.
//!
//! It is off until the curator turns it on in Settings, because the file holds the
//! whole case (variant, gene, lab history, notes) as plain text. While a case has
//! unsaved changes the copy is refreshed every few seconds. Saving, clearing or
//! closing the case deletes it, so a copy found at start-up means that the program
//! stopped without asking. Such a copy is offered in every window and is not
//! overwritten before the curator restores or deletes it.
//!
//! There is one file for all windows. When two windows have unsaved work, it holds
//! the case that changed last.

use std::time::Duration;

use super::case_io::read_case_file;
use super::*;
use crate::settings::{Appearance, RecoveryCopy};

const PERIOD: Duration = Duration::from_secs(5);

/// A copy from an earlier run is waiting for the curator's answer.
#[derive(Default)]
struct LeftBehind(bool);
impl Global for LeftBehind {}

pub(crate) fn copy_path(cx: &App) -> Option<PathBuf> {
    let settings = cx.try_global::<Appearance>()?.storage.as_ref()?;
    Some(settings.with_file_name("recovery.classivar.json"))
}

/// Called once at start-up, before any window can write a copy of its own.
pub(crate) fn look_for_copy(cx: &mut App) {
    let found = copy_path(cx).is_some_and(|path| path.exists());
    cx.set_global(LeftBehind(found));
}

fn left_behind(cx: &App) -> bool {
    cx.try_global::<LeftBehind>().is_some_and(|left| left.0)
}

fn answered(cx: &mut App) {
    cx.set_global(LeftBehind(false));
    cx.refresh_windows();
}

/// What one window knows about the copy.
pub(super) struct Recovery {
    /// The case in the copy, when this window wrote it.
    written: Option<CaseFile>,
    /// The last write failed and the curator was told.
    failed: bool,
    _timer: Task<()>,
}

impl Recovery {
    pub(super) fn start(cx: &mut Context<Workbench>) -> Self {
        let timer = cx.spawn(async move |this, cx| {
            loop {
                cx.background_executor().timer(PERIOD).await;
                if this.update(cx, |this, cx| this.refresh_copy(cx)).is_err() {
                    return; // The window is closed.
                }
            }
        });
        Self { written: None, failed: false, _timer: timer }
    }
}

impl Workbench {
    fn refresh_copy(&mut self, cx: &mut Context<Self>) {
        let wanted = crate::settings::current(cx).recovery == RecoveryCopy::On;
        if !wanted || !self.has_case_entries(cx) || !self.would_lose_work(cx) {
            self.discard_copy(cx);
            return;
        }
        let Some(path) = copy_path(cx).filter(|_| !left_behind(cx)) else { return };
        let case = self.case_file(cx);
        // The date of the copy is not a change of the case.
        let same = |old: &CaseFile| CaseFile { saved_on: case.saved_on.clone(), ..old.clone() } == case;
        if self.recovery.written.as_ref().is_some_and(same) && path.exists() {
            return;
        }
        let checked = case.check(self.rules).map_err(|error| error.to_string());
        match checked.and_then(|()| write_case(&path, &case.to_json())) {
            Ok(()) => {
                self.recovery.written = Some(case);
                self.recovery.failed = false;
            }
            Err(error) if !self.recovery.failed => {
                self.recovery.failed = true;
                let text = format!("The recovery copy could not be written: {error}. Save the case to keep your work.");
                self.set_file_status(Status::attention(text), cx);
            }
            Err(_) => {}
        }
    }

    /// Delete the copy this window wrote, if it wrote one.
    pub(super) fn discard_copy(&mut self, cx: &mut Context<Self>) {
        if self.recovery.written.take().is_some() {
            self.delete_copy(cx);
        }
    }

    /// The curator does not want the copy an earlier run left behind.
    pub(super) fn delete_left_copy(&mut self, cx: &mut Context<Self>) {
        if self.delete_copy(cx) {
            answered(cx);
        }
    }

    fn delete_copy(&mut self, cx: &mut Context<Self>) -> bool {
        let Some(path) = copy_path(cx) else { return true };
        match std::fs::remove_file(&path) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                let text = format!("The recovery copy {} could not be deleted: {error}.", path.display());
                self.set_file_status(Status::attention(text), cx);
                false
            }
            _ => true,
        }
    }

    /// Open the copy an earlier run left behind, after a question if work is on screen.
    pub(super) fn restore_copy(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(path) = copy_path(cx) else { return };
        match read_case_file(&path, self.rules) {
            Err(error) => {
                let text =
                    format!("The recovery copy could not be opened: {error}. The file is still at {}.", path.display());
                self.set_file_status(Status::attention(text), cx);
            }
            Ok(case) if self.has_case_data(cx) => {
                self.ask(Confirm::RestoreCopy(Box::new(case)));
                cx.notify();
            }
            Ok(case) => self.apply_copy(case, window, cx),
        }
    }

    pub(super) fn apply_copy(&mut self, case: CaseFile, window: &mut Window, cx: &mut Context<Self>) {
        self.apply_case(case, window, cx);
        // No file holds this case, so it stays unsaved work until the curator saves it.
        self.forget_saved();
        self.recovery.written = Some(self.case_file(cx));
        let notes = self.file_status.take().map(|status| status.text).unwrap_or_default();
        self.file_status =
            Some(Status::attention(format!("Restored from the recovery copy, not saved to a file yet. {notes}")));
        answered(cx);
    }

    pub(super) fn recovery_banner(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        if !left_behind(cx) {
            return None;
        }
        let restore = crate::look::secondary_button("recovery-restore", "Restore copy", cx)
            .small()
            .on_click(cx.listener(|this, _, window, cx| this.restore_copy(window, cx)));
        let delete = Button::new("recovery-delete")
            .label("Delete copy")
            .small()
            .ghost()
            .text_color(warning_ink())
            .on_click(cx.listener(|this, _, _, cx| this.delete_left_copy(cx)));
        let text = "ClassiVAR stopped before a case was saved. A recovery copy of it is on this computer. \
                    No new copy is kept until you restore or delete this one.";
        let card = notice(text, warning_fill(), warning_ink())
            .debug_selector(|| "recovery-banner".into())
            .child(div().flex().gap_2().pt_2().child(restore).child(delete));
        Some(div().px_4().pb_3().child(card).into_any_element())
    }
}
