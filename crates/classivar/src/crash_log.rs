//! A panic or a failed start closes the program at once, and a released Windows
//! program has no console. So the message (for a panic also the backtrace) is
//! written to `crash.log` in the program's settings folder (the newest last):
//! `%APPDATA%\\ClassiVAR` on Windows, `~/Library/Application Support/ClassiVAR` on
//! macOS. The file holds the program's own message only, never the case on screen,
//! and starts again from empty once it passes `MAX_BYTES`.

use std::io::Write;
use std::path::{Path, PathBuf};

const MAX_BYTES: u64 = 256 * 1024;

/// The program's settings folder, where its local log files are kept.
pub(crate) fn folder() -> Option<PathBuf> {
    if let Some(base) = std::env::var_os("APPDATA") {
        return Some(PathBuf::from(base).join("ClassiVAR"));
    }
    let home = std::env::var_os("HOME")?;
    Some(PathBuf::from(home).join("Library").join("Application Support").join("ClassiVAR"))
}

/// Append `text` to a local log file, creating its folder if needed. Once the file
/// is past `MAX_BYTES` it starts again from empty, so it cannot grow without limit.
pub(crate) fn append_capped(path: &Path, text: &str) -> std::io::Result<()> {
    let too_big = std::fs::metadata(path).is_ok_and(|m| m.len() > MAX_BYTES);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let mut file =
        std::fs::OpenOptions::new().create(true).append(!too_big).write(true).truncate(too_big).open(path)?;
    file.write_all(text.as_bytes())
}

/// Add one failure to `crash.log`.
pub fn record(kind: &str, message: &str) {
    if let Some(dir) = folder() {
        let text = format!("--- ClassiVAR {} {kind} ---\n{message}\n", env!("CARGO_PKG_VERSION"));
        // A report that cannot be written is dropped: the program is already failing.
        let _ = append_capped(&dir.join("crash.log"), &text);
    }
}

pub fn install() {
    let default = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        record("panic", &format!("{info}\n{}", std::backtrace::Backtrace::force_capture()));
        default(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::{MAX_BYTES, append_capped};

    #[test]
    fn a_log_grows_line_by_line_and_starts_again_past_the_limit() {
        let dir = std::env::temp_dir().join(format!("classivar-log-{}", std::process::id()));
        let path = dir.join("test.log");
        std::fs::remove_dir_all(&dir).ok();

        append_capped(&path, "first\n").expect("the first line is written");
        append_capped(&path, "second\n").expect("the second line is written");
        assert_eq!(std::fs::read_to_string(&path).expect("readable"), "first\nsecond\n");

        std::fs::write(&path, vec![b'x'; usize::try_from(MAX_BYTES).expect("fits") + 1]).expect("filled");
        append_capped(&path, "after\n").expect("the full log is restarted");
        assert_eq!(std::fs::read_to_string(&path).expect("readable"), "after\n");
        std::fs::remove_dir_all(&dir).ok();
    }
}
