//! File names and writing a case file safely.

use super::*;

/// A file name for the save dialog, made from the variant name. Anything that is
/// not a letter, digit, dash or dot becomes an underscore, so the name is safe on every system.
pub(super) fn suggested_file_name(variant: &str) -> String {
    let stem: String = variant
        .trim()
        .chars()
        .take(40)
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '.' { c } else { '_' })
        .collect();
    let stem = if stem.is_empty() { "case".to_string() } else { stem };
    // Windows refuses CON.classivar.json even with an extension, so a reserved
    // device name gets a prefix rather than a raw OS error at save time.
    let reserved = |name: &str| {
        let base = name.split('.').next().unwrap_or(name).to_ascii_uppercase();
        matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
            || (base.len() == 4
                && (base.starts_with("COM") || base.starts_with("LPT"))
                && base.as_bytes()[3].is_ascii_digit()
                && base.as_bytes()[3] != b'0')
    };
    let stem = if reserved(&stem) { format!("_{stem}") } else { stem };
    format!("{stem}.classivar.json")
}

pub(super) fn write_case(path: &PathBuf, json: &str) -> Result<(), String> {
    // A temp file next to the target first, then a rename over it: a failed
    // write or a crash leaves the old case intact instead of truncating it.
    let temp = path.with_file_name(match path.file_name() {
        Some(name) => format!("{}.tmp", name.to_string_lossy()),
        None => "case.tmp".to_string(),
    });
    let remove = |p: &PathBuf| {
        let _ = std::fs::remove_file(p);
    };
    if let Err(error) = std::fs::write(&temp, json) {
        remove(&temp);
        return Err(error.to_string());
    }
    if let Err(error) = std::fs::rename(&temp, path) {
        remove(&temp);
        return Err(format!("the file was written, but the old copy could not be replaced: {error}"));
    }
    Ok(())
}

/// Where the save dialog starts: the user's Documents folder. Saving into the
/// program's working directory (often the repository) is how case files end up
/// committed by accident.
pub(super) fn default_save_folder() -> PathBuf {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(PathBuf::from);
    if let Some(home) = home {
        let documents = home.join("Documents");
        return if documents.is_dir() { documents } else { home };
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use classivar_core::{CASE_FORMAT, CaseFile, GeneDecision, RuleSet};

    use super::{suggested_file_name, write_case};
    use crate::view::case_io::read_case_file;

    /// A case that differs from the others only in its variant name, so a test can tell which one is on disk.
    fn case_named(variant: &str) -> CaseFile {
        let rules = RuleSet::builtin().expect("the built-in rules are valid");
        CaseFile {
            comparison_record: None,
            review: Default::default(),
            format: CASE_FORMAT,
            app_version: "1.0.0".into(),
            saved_on: "2026-12-12".into(),
            rule_set: rules.reference(),
            variant: variant.into(),
            gene: String::new(),
            gene_decision: GeneDecision::NotDecided,
            today: vec![],
            records: vec![],
            identity: None,
            condition: None,
        }
    }

    /// An empty folder for one test's files. Emptied first, so an old run cannot leave files behind.
    fn fresh_folder(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("classivar-save-{}-{tag}", std::process::id()));
        std::fs::remove_dir_all(&dir).ok();
        std::fs::create_dir_all(&dir).expect("the temp folder is writable");
        dir
    }

    #[test]
    fn a_successful_save_replaces_the_old_case_and_opens_as_the_new_one() {
        let rules = RuleSet::builtin().expect("the built-in rules are valid");
        let dir = fresh_folder("success");
        let path = dir.join("case.classivar.json");
        write_case(&path, &case_named("old variant").to_json()).expect("the first save");
        write_case(&path, &case_named("new variant").to_json()).expect("the second save");
        assert_eq!(read_case_file(&path, rules).expect("it opens").variant, "new variant");
        assert!(!dir.join("case.classivar.json.tmp").exists(), "the temporary copy is gone");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_save_that_cannot_write_leaves_the_old_case_and_it_still_opens() {
        let rules = RuleSet::builtin().expect("the built-in rules are valid");
        let dir = fresh_folder("blocked");
        let path = dir.join("case.classivar.json");
        write_case(&path, &case_named("old variant").to_json()).expect("the first save");
        // A folder where the temporary copy should go makes the write fail.
        std::fs::create_dir(dir.join("case.classivar.json.tmp")).expect("the blocking folder");
        assert!(write_case(&path, &case_named("new variant").to_json()).is_err(), "the failed save is reported");
        assert_eq!(read_case_file(&path, rules).expect("it still opens").variant, "old variant");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(windows)]
    #[test]
    fn a_save_that_cannot_replace_the_file_keeps_the_old_case() {
        use std::os::windows::fs::OpenOptionsExt;
        // Another program has the case open and shares no access, so Windows cannot replace it.
        let rules = RuleSet::builtin().expect("the built-in rules are valid");
        let dir = fresh_folder("held");
        let path = dir.join("case.classivar.json");
        write_case(&path, &case_named("old variant").to_json()).expect("the first save");
        let held = std::fs::OpenOptions::new().read(true).share_mode(0).open(&path).expect("the file is held");
        let error = write_case(&path, &case_named("new variant").to_json()).expect_err("the replace is refused");
        assert!(error.contains("old copy could not be replaced"), "{error}");
        drop(held);
        assert_eq!(read_case_file(&path, rules).expect("it still opens").variant, "old variant");
        assert!(!dir.join("case.classivar.json.tmp").exists(), "the temporary copy is removed");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn file_names_are_safe() {
        assert_eq!(suggested_file_name("NM_007294.4:c.5266dup"), "NM_007294.4_c.5266dup.classivar.json");
        assert_eq!(suggested_file_name("  "), "case.classivar.json");
        assert_eq!(suggested_file_name("a/b\\c:d*e"), "a_b_c_d_e.classivar.json");
        assert!(suggested_file_name(&"x".repeat(200)).len() < 60);
        // Windows device names cannot be used as file names, even with an extension.
        assert_eq!(suggested_file_name("CON"), "_CON.classivar.json");
        assert_eq!(suggested_file_name("com1"), "_com1.classivar.json");
        assert_eq!(suggested_file_name("COM10"), "COM10.classivar.json");
    }
}
