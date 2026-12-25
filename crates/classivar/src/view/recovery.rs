//! The recovery copy: unsaved work kept in a file, so a crash does not lose it.
//!
//! It is off until the curator turns it on in Settings, because the file holds the
//! whole case (variant, gene, lab history, notes) as plain text. While a case has
//! unsaved changes, its window checks every second and writes what changed.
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

const PERIOD: Duration = Duration::from_secs(1);

/// The copy of one window.
pub(super) struct Recovery {
    /// The file this window owns and the case in it.
    copy: Option<(PathBuf, CaseFile)>,
    /// The case came from a copy a crash left behind. Its copy stays up to date until the
    /// case is saved, cleared, replaced or closed, also when the setting is off.
    restored: bool,
    /// Copies that are no longer needed but could not be deleted yet.
    unwanted: Vec<PathBuf>,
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
        Self { copy: None, restored: false, unwanted: Vec::new(), reported: None, _timer: timer, _setting: setting }
    }
}

impl Workbench {
    /// Make the copy match the case: write it, delete it, or leave it.
    pub(super) fn refresh_copy(&mut self, cx: &mut Context<Self>) {
        let wanted = self.recovery.restored || crate::settings::current(cx).recovery == RecoveryCopy::On;
        let written = if wanted && self.has_case_entries(cx) && self.would_lose_work(cx) {
            self.write_copy(cx).map_err(|error| {
                format!("The recovery copy could not be written: {error}. Save the case to keep your work.")
            })
        } else {
            self.discard_copy();
            Ok(())
        };
        let deleted = self.delete_unwanted();
        self.report(written.and(deleted), cx);
    }

    fn write_copy(&mut self, cx: &mut Context<Self>) -> Result<(), String> {
        claim(cx)?;
        let case = self.case_for_copy(cx);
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

    /// The case as the copy holds it. It names the rules the case was saved with, so a restored
    /// case still says that other rules made the classes the curator saw.
    fn case_for_copy(&self, cx: &App) -> CaseFile {
        let case = self.case_file(cx);
        CaseFile { rule_set: self.opened_rules.clone().unwrap_or_else(|| case.rule_set.clone()), ..case }
    }

    /// This window's copy is no longer needed. When the file cannot be deleted now, the next
    /// check tries again and tells the curator. When the window closes first, the copy is
    /// offered at the next start, where it can be deleted.
    pub(super) fn discard_copy(&mut self) {
        self.recovery.restored = false;
        self.recovery.unwanted.extend(self.recovery.copy.take().map(|(path, _)| path));
        self.delete_unwanted().ok();
    }

    fn delete_unwanted(&mut self) -> Result<(), String> {
        let mut result = Ok(());
        self.recovery.unwanted.retain(|path| match files::delete(path) {
            Ok(()) => false,
            Err(problem) => {
                result = Err(problem);
                true
            }
        });
        result
    }

    /// Show a problem once. A message that already asks for attention stays; the
    /// next check brings this one again.
    fn report(&mut self, result: Result<(), String>, cx: &mut Context<Self>) {
        let Err(problem) = result else {
            self.recovery.reported = None;
            return;
        };
        let busy = self.file_status.as_ref().is_some_and(|status| status.tone == Tone::Attention);
        if !busy && self.recovery.reported.as_ref() != Some(&problem) {
            self.set_file_status(Status::attention(problem.clone()), cx);
            self.recovery.reported = Some(problem);
        }
    }

    /// The curator does not want the copy that was left behind.
    pub(super) fn delete_left_copy(&mut self, cx: &mut Context<Self>) {
        let Some(path) = files::left_behind(cx) else { return };
        match files::delete(&path) {
            Ok(()) => {
                files::take(&path, cx);
            }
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
        // The question may have waited while another window restored or deleted this copy.
        if !files::take(&path, cx) {
            let text = "This recovery copy was already restored or deleted in another window.";
            self.set_file_status(Status::attention(text), cx);
            return;
        }
        self.apply_case(case, window, cx);
        // No other file holds this case, so it stays unsaved work until the curator saves it.
        self.forget_saved();
        self.recovery.restored = true;
        self.recovery.copy = Some((path, self.case_for_copy(cx)));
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
