//! The recovery copy: unsaved work kept in a file, so a crash does not lose it.
//!
//! It is off until the curator turns it on in Settings, because the file holds the
//! whole case (variant, gene, lab history, notes) as plain text. While a case has
//! unsaved changes, its window checks every few seconds and writes what changed.
//! Saving, clearing, replacing or closing the case deletes the copy. A copy that is
//! still there at start-up means that the program stopped without asking; it is
//! offered in every window and stays until the curator restores or deletes it.
//! `files.rs` names the files.

use std::time::Duration;

use super::case_io::read_case_file;
use super::*;
use crate::settings::{Appearance, RecoveryCopy};

mod files;
pub(crate) use files::{claim, folder};

const PERIOD: Duration = Duration::from_secs(5);

/// The copy of one window.
pub(super) struct Recovery {
    /// The file this window owns and the case in it.
    copy: Option<(PathBuf, CaseFile)>,
    /// The problem the curator was already told about.
    reported: Option<String>,
    _timer: Task<()>,
    _setting: Subscription,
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
        // Turning the setting off deletes the copy at once.
        let setting = cx.observe_global::<Appearance>(|this, cx| this.refresh_copy(cx));
        Self { copy: None, reported: None, _timer: timer, _setting: setting }
    }
}

impl Workbench {
    /// Make the copy match the case: write it, delete it, or leave it.
    pub(super) fn refresh_copy(&mut self, cx: &mut Context<Self>) {
        let wanted = crate::settings::current(cx).recovery == RecoveryCopy::On;
        if wanted && self.has_case_entries(cx) && self.would_lose_work(cx) {
            let written = self.write_copy(cx);
            self.report(written.map_err(|error| {
                format!("The recovery copy could not be written: {error}. Save the case to keep your work.")
            }));
        } else {
            self.discard_copy(cx);
        }
        cx.notify();
    }

    fn write_copy(&mut self, cx: &mut Context<Self>) -> Result<(), String> {
        claim(cx)?;
        let case = self.case_file(cx);
        let path = match &self.recovery.copy {
            // The date of the copy is not a change of the case.
            Some((path, old))
                if path.exists() && CaseFile { saved_on: case.saved_on.clone(), ..old.clone() } == case =>
            {
                return Ok(());
            }
            Some((path, _)) => path.clone(),
            None => files::unused(cx).ok_or("no configuration folder is available")?,
        };
        case.check(self.rules).map_err(|error| error.to_string())?;
        write_case(&path, &case.to_json())?;
        self.recovery.copy = Some((path, case));
        Ok(())
    }

    /// Delete this window's copy. After a failure the next check tries again; if the window
    /// closes first, the copy is offered at the next start, where it can be deleted.
    pub(super) fn discard_copy(&mut self, _cx: &mut Context<Self>) {
        let Some((path, _)) = &self.recovery.copy else { return };
        let deleted = files::delete(path);
        if deleted.is_ok() {
            self.recovery.copy = None;
        }
        self.report(deleted);
    }

    /// Show a problem once. A message that already asks for attention stays; the
    /// next check brings this one again.
    fn report(&mut self, result: Result<(), String>) {
        let Err(problem) = result else {
            self.recovery.reported = None;
            return;
        };
        let busy = self.file_status.as_ref().is_some_and(|status| status.tone == Tone::Attention);
        if !busy && self.recovery.reported.as_ref() != Some(&problem) {
            self.file_status = Some(Status::attention(problem.clone()));
            self.recovery.reported = Some(problem);
        }
    }

    /// The curator does not want the copy that was left behind.
    pub(super) fn delete_left_copy(&mut self, cx: &mut Context<Self>) {
        let Some(path) = files::left_behind(cx) else { return };
        match files::delete(&path) {
            Ok(()) => files::answered(&path, cx),
            Err(problem) => self.set_file_status(Status::attention(problem), cx),
        }
    }

    /// Open the copy that was left behind, after a question if work is on screen.
    pub(super) fn restore_copy(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(path) = files::left_behind(cx) else { return };
        match read_case_file(&path, self.rules) {
            Err(error) => {
                let place = path.display();
                let text = format!("The recovery copy could not be opened: {error}. The file is still at {place}.");
                self.set_file_status(Status::attention(text), cx);
            }
            Ok(case) if self.has_case_data(cx) => {
                self.ask(Confirm::RestoreCopy(path, Box::new(case)));
                cx.notify();
            }
            Ok(case) => self.apply_copy(path, case, window, cx),
        }
    }

    pub(super) fn apply_copy(&mut self, path: PathBuf, case: CaseFile, window: &mut Window, cx: &mut Context<Self>) {
        self.apply_case(case, window, cx);
        // No other file holds this case, so it stays unsaved work until the curator saves it.
        self.forget_saved();
        files::answered(&path, cx);
        self.recovery.copy = Some((path, self.case_file(cx)));
        let opened = self.file_status.take().map(|status| status.text).unwrap_or_default();
        let notes = opened.trim_start_matches("Opened.");
        self.file_status =
            Some(Status::attention(format!("Restored from the recovery copy, not saved to a file yet.{notes}")));
        cx.notify();
    }

    pub(super) fn recovery_banner(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        files::left_behind(cx)?;
        let restore = crate::look::secondary_button("recovery-restore", "Restore copy", cx)
            .small()
            .on_click(cx.listener(|this, _, window, cx| this.restore_copy(window, cx)));
        let delete = Button::new("recovery-delete")
            .label("Delete copy")
            .small()
            .ghost()
            .text_color(warning_ink())
            .on_click(cx.listener(|this, _, _, cx| this.delete_left_copy(cx)));
        let text = "ClassiVAR stopped before a case was saved. A recovery copy of it is on this computer.";
        let card = notice(text, warning_fill(), warning_ink())
            .debug_selector(|| "recovery-banner".into())
            .child(div().flex().gap_2().child(restore).child(delete));
        Some(div().px_4().pb_3().child(card).into_any_element())
    }
}
