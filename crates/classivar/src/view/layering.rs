//! The layering rule, enforced against drift: the drawing code under `view/` never
//! talks to the network and never parses a rule file it was handed (the embedded
//! rule set, `RuleSet::builtin()`, is the one allowed exception). The manifests already keep
//! HTTP out of `classivar-core`; this keeps it out of the screen too. Looking things
//! up goes through `classivar-sources`, and reading a rule file stays in
//! `rule_file.rs` and `main.rs`.

use std::fs;
use std::path::{Path, PathBuf};

/// Text that must not appear in the non-test code of `view/`.
const FORBIDDEN: [&str; 8] =
    ["rgb(", "rgba(", "ureq", "std::net", "reqwest", "toml::", "RuleSet::parse", "parse_unsigned"];

fn rust_files(dir: &Path, found: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(dir).expect("the view directory can be read") {
        let path = entry.expect("a directory entry").path();
        if path.is_dir() {
            rust_files(&path, found);
        } else if path.extension().is_some_and(|extension| extension == "rs") {
            found.push(path);
        }
    }
}

/// The shipped code of a file: every line except comments and the items gated by
/// `#[cfg(test)]`. A gated item is a `use`, an `impl` or a module; the scan skips
/// just that item, so production code after a gated `use` is still checked.
fn shipped_code(text: &str) -> String {
    let mut kept = Vec::new();
    let mut lines = text.lines();
    while let Some(line) = lines.next() {
        let trimmed = line.trim();
        if trimmed.starts_with("#[cfg(test)]") {
            skip_item(&mut lines);
        } else if !trimmed.starts_with("//") {
            kept.push(line);
        }
    }
    kept.join("\n")
}

/// Consume the item that follows an attribute: more attributes, then lines until the
/// braces balance and a line ends with `;` or `}`.
fn skip_item<'a>(lines: &mut impl Iterator<Item = &'a str>) {
    let mut depth: i32 = 0;
    for line in lines {
        let trimmed = line.trim();
        if depth == 0 && trimmed.starts_with("#[") {
            continue;
        }
        depth += line.matches('{').count() as i32 - line.matches('}').count() as i32;
        if depth <= 0 && (trimmed.ends_with(';') || trimmed.ends_with('}')) {
            return;
        }
    }
}

/// The forbidden words a file's shipped code contains.
fn violations(text: &str) -> Vec<&'static str> {
    let code = shipped_code(text);
    FORBIDDEN.into_iter().filter(|word| code.contains(word)).collect()
}

#[test]
fn view_code_never_reaches_for_the_network_or_parses_a_rule_file() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("src").join("view");
    let mut files = vec![root.with_extension("rs")];
    rust_files(&root, &mut files);
    assert!(files.len() > 50, "the scan found only {} files, so the path is wrong", files.len());
    // Files that must be scanned: if one moves or the filter grows, the test says so
    // instead of checking less without notice.
    for known in ["actions.rs", "panels/criteria.rs", "panels/guided/row.rs", "panels/helpers/apply.rs"] {
        assert!(files.contains(&root.join(known)), "{known} is no longer scanned");
    }
    let skipped = root.join("ui_tests");
    for path in files.iter().filter(|path| !path.starts_with(&skipped) && !path.ends_with("layering.rs")) {
        let text = fs::read_to_string(path).expect("a source file can be read");
        // A file whose shipped code is empty was swallowed by a misread test block.
        assert!(!shipped_code(&text).trim().is_empty(), "{} has no shipped code left to check", path.display());
        let bad = violations(&text);
        assert!(bad.is_empty(), "{} uses {bad:?}; use theme tokens, classivar-sources or rule_file.rs", path.display());
    }
}

#[test]
fn the_check_catches_a_violation_and_ignores_test_code_and_comments() {
    assert!(violations("let color = rgb(0x000000);").contains(&"rgb("));
    assert_eq!(violations("let r = RuleSet::parse(text);"), vec!["RuleSet::parse"]);
    assert!(violations("// ureq is mentioned here\nfn draw() {}").is_empty());
    assert!(violations("fn draw() {}\n#[cfg(test)]\nmod tests {\n    fn t() { RuleSet::parse(\"\"); }\n}").is_empty());
    // A gated `use` or `impl` hides only itself: the code after it is still scanned.
    let after_gated_use = "#[cfg(test)]\nuse paint::to_window;\nfn draw() { ureq::get(\"x\"); }";
    assert_eq!(violations(after_gated_use), vec!["ureq"]);
    let after_gated_impl = "#[cfg(test)]\nimpl Workbench {\n    fn t() { toml::from_str(\"\"); }\n}\nfn draw() { std::net::TcpStream::connect(\"x\"); }";
    assert_eq!(violations(after_gated_impl), vec!["std::net"]);
}
