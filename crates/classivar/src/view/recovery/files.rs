//! Where the recovery copies are, and which running program may use them.
//!
//! Every running program has its own number and every window its own file,
//! `recovery-<program>-<window>.classivar.json`, so none replaces or deletes the copy of
//! another. A program owns a number while it holds the lock on `recovery-<program>.lock`.
//! The system releases a lock when a program ends, also after a crash, so the copies of a
//! number that nobody holds were left behind.

use std::collections::BTreeSet;
use std::fs::{File, TryLockError};
use std::path::{Path, PathBuf};

use gpui_kit::{App, BorrowAppContext, Global};

use crate::settings::Appearance;

const START: &str = "recovery-";
const END: &str = ".classivar.json";

#[derive(Default)]
struct Copies {
    /// The numbers this program holds, for as long as it runs: its own number first, then
    /// those of programs that left copies behind.
    held: Vec<(u32, File)>,
    left_behind: Vec<PathBuf>,
}
impl Global for Copies {}

/// The folder of the copies: the one that holds the preferences.
pub(crate) fn folder(cx: &App) -> Option<PathBuf> {
    Some(cx.try_global::<Appearance>()?.storage.as_ref()?.parent()?.to_path_buf())
}

/// Take a number for this program, and the numbers of programs that stopped and left copies
/// behind. Does nothing when that already succeeded.
pub(crate) fn claim(cx: &mut App) -> Result<(), String> {
    if cx.try_global::<Copies>().is_some() {
        return Ok(());
    }
    let folder = folder(cx).ok_or("no configuration folder is available")?;
    let copies = take_numbers(&folder).map_err(|error| error.to_string())?;
    cx.set_global(copies);
    cx.refresh_windows();
    Ok(())
}

fn take_numbers(folder: &Path) -> std::io::Result<Copies> {
    let used: BTreeSet<u32> = files(folder)?.into_iter().map(|(program, _)| program).collect();
    let mut copies = Copies::default();
    // The first free number is this program's own.
    for program in 1.. {
        if let Some(lock) = lock(folder, program)? {
            copies.held.push((program, lock));
            break;
        }
    }
    for program in used {
        if copies.held[0].0 != program
            && let Some(lock) = lock(folder, program)?
        {
            copies.held.push((program, lock));
        }
    }
    // Read the folder again: only now can no other program change these files.
    for (program, path) in files(folder)? {
        if !copies.held.iter().any(|(held, _)| *held == program) {
            continue;
        }
        if path.extension().is_some_and(|extension| extension == "tmp") {
            // Half written: it cannot be opened, but it can hold a part of a case. A file that
            // is in use now is tried again at the next start.
            std::fs::remove_file(path).ok();
        } else {
            copies.left_behind.push(path);
        }
    }
    copies.left_behind.sort();
    Ok(copies)
}

/// The lock on a number, or None while another running program holds it.
fn lock(folder: &Path, program: u32) -> std::io::Result<Option<File>> {
    let path = folder.join(format!("{START}{program}.lock"));
    let file = File::options().create(true).truncate(false).write(true).open(path)?;
    match file.try_lock() {
        Ok(()) => Ok(Some(file)),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(error)) => Err(error),
    }
}

/// The copies and half-written copies in the folder, each with the number of its program.
fn files(folder: &Path) -> std::io::Result<Vec<(u32, PathBuf)>> {
    let mut found = Vec::new();
    for entry in std::fs::read_dir(folder)? {
        let path = entry?.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        let is_copy = name.ends_with(END) || name.ends_with(".tmp");
        let program = name.strip_prefix(START).and_then(|rest| rest.split_once('-')?.0.parse().ok());
        if let (true, Some(program)) = (is_copy, program) {
            found.push((program, path));
        }
    }
    Ok(found)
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

/// A file name of this program that no other copy uses.
pub(super) fn unused(cx: &App) -> Option<PathBuf> {
    let folder = folder(cx)?;
    let (program, _) = cx.try_global::<Copies>()?.held.first()?;
    (1..).map(|window: u32| folder.join(format!("{START}{program}-{window}{END}"))).find(|path| !path.exists())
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
