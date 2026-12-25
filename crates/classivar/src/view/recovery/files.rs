//! Where the recovery copies are, and which running program may use them.
//!
//! Each window has its own file, `recovery-<number>.classivar.json`, so one window
//! never replaces or deletes the copy of another. The program that holds the lock on
//! `recovery.lock` owns all of them. The system releases a lock when a program ends,
//! also after a crash, so every copy that is there when the lock is taken was left behind.

use std::fs::{File, TryLockError};
use std::path::{Path, PathBuf};

use gpui_kit::{App, BorrowAppContext, Global};

use crate::settings::Appearance;

const LOCK: &str = "recovery.lock";
const START: &str = "recovery-";
const END: &str = ".classivar.json";

#[derive(Default)]
struct Copies {
    /// Held for as long as the program runs.
    lock: Option<File>,
    left_behind: Vec<PathBuf>,
}
impl Global for Copies {}

/// The folder of the copies: the one that holds the preferences.
pub(crate) fn folder(cx: &App) -> Option<PathBuf> {
    Some(cx.try_global::<Appearance>()?.storage.as_ref()?.parent()?.to_path_buf())
}

/// Become the owner of the copies, unless another running program is. The first success
/// also finds the copies left behind.
pub(crate) fn claim(cx: &mut App) -> Result<(), String> {
    if cx.try_global::<Copies>().is_some_and(|copies| copies.lock.is_some()) {
        return Ok(());
    }
    let folder = folder(cx).ok_or("no configuration folder is available")?;
    let lock = File::options().create(true).truncate(false).write(true).open(folder.join(LOCK));
    let lock = lock.map_err(|error| error.to_string())?;
    lock.try_lock().map_err(|error| match error {
        TryLockError::WouldBlock => "another running ClassiVAR keeps the recovery copies".to_string(),
        TryLockError::Error(error) => error.to_string(),
    })?;
    let left_behind = find(&folder).map_err(|error| error.to_string())?;
    cx.set_global(Copies { lock: Some(lock), left_behind });
    cx.refresh_windows();
    Ok(())
}

/// The copies in the folder. A half-written temporary file is deleted: it cannot be
/// opened, but it can hold a part of a case.
fn find(folder: &Path) -> std::io::Result<Vec<PathBuf>> {
    let mut copies = Vec::new();
    for entry in std::fs::read_dir(folder)? {
        let path = entry?.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
        if name.starts_with(START) && name.ends_with(END) {
            copies.push(path);
        } else if name.starts_with(START) && name.ends_with(".tmp") {
            // A file that is in use now is tried again at the next start.
            std::fs::remove_file(path).ok();
        }
    }
    copies.sort();
    Ok(copies)
}

/// The next copy waiting for the curator's answer.
pub(super) fn left_behind(cx: &App) -> Option<PathBuf> {
    cx.try_global::<Copies>()?.left_behind.first().cloned()
}

/// Take a copy off the waiting list, because the curator restored or deleted it. False
/// when it was not there any more: another window was faster.
pub(super) fn take(path: &Path, cx: &mut App) -> bool {
    let waiting = |cx: &App| cx.try_global::<Copies>().map_or(0, |copies| copies.left_behind.len());
    let before = waiting(cx);
    cx.update_global::<Copies, _>(|copies, _| copies.left_behind.retain(|left| left != path));
    cx.refresh_windows();
    waiting(cx) < before
}

/// A file name that no other copy uses.
pub(super) fn unused(cx: &App) -> Option<PathBuf> {
    let folder = folder(cx)?;
    (1..).map(|number: u32| folder.join(format!("{START}{number}{END}"))).find(|path| !path.exists())
}

/// Delete a copy. One that is already gone is fine.
pub(super) fn delete(path: &Path) -> Result<(), String> {
    match std::fs::remove_file(path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
            Err(format!("The recovery copy {} could not be deleted: {error}.", path.display()))
        }
        _ => Ok(()),
    }
}
