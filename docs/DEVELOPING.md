# Developing ClassiVAR

This is the practical guide: how to build, test, change and review the app. The architecture itself is in `ARCHITECTURE.md`; current status is in `ROADMAP.md`.

## Prerequisites

- Rust **1.98.1** (pinned by `rust-toolchain.toml`; `rustup` installs it on the first `cargo` command).
- Windows: Visual Studio C++ build tools, Windows SDK, CMake. macOS: Xcode command-line tools (CI compiles and tests there on an Apple-silicon `macos-15` runner; a local developer setup has not been tried).
- Network access for the first build (crates). The UI smoke test never calls the gene sources, so it runs offline; only `cargo test -p classivar-sources -- --ignored` and the weekly CI job use the network.

## First run

```powershell
cargo build -p classivar
cargo run -p classivar
```

The first build compiles GPUI and takes several minutes. The app opens at 1240×900 with a 960×600 minimum.

Try a corrected rule file without rebuilding:

```powershell
cargo run -p classivar -- --rules path\to\acmg-amp-points.toml
```

The file is checked at start-up; an invalid file stops the program with the reason.

## Fast UI iteration & prototyping

Debug builds (`cargo run -p classivar`) include two extra developer aids that are compiled out of release builds (`#[cfg(debug_assertions)]`):

- **Live reload of theme and rules:** edits saved to `crates/classivar/assets/classivar-theme.json` (or `--theme <file.json>`) and `--rules <file.toml>` are picked up automatically off the UI thread and re-applied without restarting. Theme reloads run the WCAG contrast checks and surface any warning in the status banner; invalid JSON or invalid TOML is skipped while keeping the previous state.
- **What a rules reload does:** today's evidence is carried to the new rules, and the status lists what changed. Earlier reports keep the evidence they recorded; a report that uses a criterion the new rules lack is named in the status and cannot be scored. An open strength guide closes, and helper boxes that no longer fit are rebuilt. A file that cannot be read is reported once; saving it again reloads it.
- **Limits of live reload (debug builds only):** the text-box subscriptions of the old helpers are not freed when an edit changes the number of PM3 or de novo rows; two files saved within one 350 ms poll show one status message; each reloaded rule set stays in memory until the program ends (about 70 kB each).
- **Debug startup flags:** pass `--open <case.classivar.json>` to launch directly into a saved case (skipping the welcome screen) and/or `--theme <theme.json>` to test an alternate theme file:

```powershell
cargo run -p classivar -- --open path\to\case.classivar.json --rules path\to\rules.toml --theme path\to\theme.json
```

Release builds keep only `--rules <rule-file.toml>`.

**Prototyping new screens in HTML/CSS:** for rapid layout experiments before writing GPUI panels, copy `docs/design/prototype/starter.html` (styled by `docs/design/prototype/tokens.css`, using real published RYR1 case data) and launch the zero-dependency live-reload server:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/prototype.ps1
```

It serves `docs/design/prototype/` on `127.0.0.1:4173`, reloads on edits, and pulls live colours from `crates/classivar/assets/classivar-theme.json`. See `docs/design/prototype/README.md`.

## The merge gate

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check.ps1
```

```sh
sh scripts/check.sh
```

Both scripts require Python 3.11+, Node.js 22.24+, the `wasm32-unknown-unknown` target, matching `wasm-bindgen-cli`, and the pinned Rust tools. They run formatting, Clippy on all targets, workspace tests, a debug build, Python tests, `scripts/check_quality.py`, `scripts/check_repo.py` (damaged text; a changed rule needs a new version and a line in the roadmap), the licence list (Windows only), the parser replay in `fuzz/`, the locked WebAssembly build and native-parity check, and the web test suite and production build. The quality check compares both generated reports with the tracked Markdown, checks production file sizes and runs Clippy on release code. New release warnings fail the check. The existing exceptions for function length and cognitive complexity (how hard control flow is to follow) have individual ceilings. The browser app has no exceptions: its lint step checks file length, function length and complexity. They also run `cargo audit`, `cargo machete crates` and the browser tests when those tools are installed, and name each one they skip. CI always runs them. The rule check compares with `origin/main`, so fetch first. The Node version is in `.node-version`.

Use `python scripts/check_quality.py reports` to check just the reports. Use `python scripts/check_quality.py sources release` for size and release checks. Run commands from the workspace root. See [Robustness checks](ROBUSTNESS.md) for parser tests and mutation testing.

### Human review of external rules

Only a qualified reviewer can supply a human approval. Give them the [reviewer guide](review/REVIEWER-GUIDE.md): it says what to check and what each verdict means. Keep the file unverified while reviewing it. Prepare the final file with its intended status, named reviewer and date. Review that exact file. Compute its SHA-256 fingerprint with line endings normalized to LF, for example on Windows with Python 3.11+.

```powershell
python -c "import hashlib,pathlib,sys; data=pathlib.Path(sys.argv[1]).read_bytes().replace(b'\r\n',b'\n'); print(hashlib.sha256(data).hexdigest())" path\to\rules.toml
```

Each approving human entry in the adjacent `review-signoff.toml` needs that lowercase hash in `rules_sha256`. A change to the file, including a comment or review metadata, requires a new review. Never copy the hash from a draft into an approval for the final file. A human entry for that exact hash marked `disagrees` or `not checked` blocks reviewed status even when another entry approves. Resolve the issue with the reviewers before issuing a final sign-off file. Keep earlier review records for audit. A fingerprint detects changed content. It cannot establish who performed a review or whether the rules are clinically correct. The embedded rules remain unverified.

### Local diagnostics

Set `CLASSIVAR_DIAGNOSTICS=1` before launch to log source name, outcome category, elapsed time and program version in `diagnostics.log` beside the crash log. It is off by default. No case fields, queries or raw error messages are included. Nothing is uploaded. A cancelled request may produce no event.

Targeted runs:

```powershell
cargo test -p classivar-core            # engine, rules, case files, reevaluation
cargo test -p classivar-sources         # parsers, offline samples
cargo test -p classivar-sources -- --ignored   # real ClinGen/G2P/PanelApp calls
cargo test -p classivar                 # app-level: colours, scale, file names, gene list, settings
```

The live tests are excluded from the merge gate on purpose: a service outage must not block a merge. Run them before a release and after any report of a wrong gene answer.

## Verify the window, not just the tests

Unit tests do not draw a screen. A stack overflow, a bad binding, or an unreadable dark theme only shows up in a real window.

```powershell
cargo build -p classivar
powershell -ExecutionPolicy Bypass -File scripts/gui-smoke.ps1
```

`scripts/gui-smoke.ps1`:

- refuses to click or capture unless ClassiVAR is the foreground window;
- captures only the window's client area (an always-on-top window could still overlap it, so do not run it over one);
- starts from the light theme, tests light → dark → light with the saved choice, gene fill-in suggestions, the PVS1 guide, and clearing the gene box;
- restores the theme preference it found and writes screenshots to `%TEMP%\classivar-smoke`.

It finds controls by their accessible names (for example `PVS1:*not applied*`, `PVS1 Very strong:*`, `Dark theme`). Text boxes carry an `aria_label`, which is their accessible name, so a box is found by that label (for example `Predictor score`, `De novo patients, highly-specific (parents confirmed)`); renaming one means updating the script.

A click on a button that is outside the visible part of the criteria list does nothing, and an open helper panel (it opens below the "Evidence helpers" bar) pushes criteria rows down. So the script scrolls first: `Scroll-To-Button` (for rows of the list, which can also hide under the pane header) and `Bring-Into-View` (a safety net for buttons below the window). When you add a panel above the list, expect to add `Scroll-To-Button` calls before the clicks that follow it. Plain text on screen is not visible to the script; check it in the screenshots.

It is Windows-only because it drives UI Automation. The paths it does **not** cover and that need a human click: Save/Open dialogs, keyboard-only use, macOS.

## Where things live

| You want to change… | Edit |
|---|---|
| criterion wording, points, caps, class limits, exclusivity, double-counting cautions, PVS1 guide | `rules/acmg-amp-points.toml` |
| the shape of the rule file (types) | `crates/classivar-core/src/rules/` (`basics.rs`, `criterion.rs`, `tables.rs`) |
| how rules are checked at load | `crates/classivar-core/src/rules/check*.rs` |
| how a score or count is read against a table | `crates/classivar-core/src/rules/read.rs` |
| scoring, conflicts, caps, warnings | `crates/classivar-core/src/assess/` (`mod.rs`, `item.rs`, `pairs.rs`) |
| the rows of the 2015 combining table | `rules/acmg-amp-points.toml` (`[[combining_table]]`) |
| how the table is read and explained | `crates/classivar-core/src/combining_table.rs`, `combining_table/explain.rs` |
| reported-variant comparison and verdict | `crates/classivar-core/src/reevaluate.rs` |
| saved-case JSON and version checks | `crates/classivar-core/src/case.rs` |
| ClinGen/G2P/PanelApp access | `crates/classivar-sources/src/` |
| screen state, its types and the constructor | `crates/classivar/src/view.rs` |
| what a click or key does, earlier records, gene lookups, save and open, the question window | `crates/classivar/src/view/` (`actions.rs`, `records.rs`, `gene.rs`, `case_io.rs`, `confirm.rs`) |
| bringing saved or copied evidence onto today's rules | `crates/classivar-core/src/carry.rs` (`carry_forward`), for both apps |
| drawing (top bar, panels, criteria, result, history) | `crates/classivar/src/view/panels/` (one file per panel) |
| the Evidence helpers bar (which helpers show, and their buttons) | `crates/classivar/src/view/panels/helper_bar.rs` |
| an evidence helper: what its typed values mean, and its panel | `crates/classivar/src/view/panels/helpers/` (one file each); its open/typed state is in `crates/classivar/src/view/helper_state.rs` |
| the app's own colours and their contrast test | `crates/classivar/src/design.rs` |
| gene suggestions | `crates/classivar/src/genes.rs` |
| theme preference | `crates/classivar/src/settings.rs` |

## State in one screen

`Workbench` (in `view.rs`) owns:

- `mode`: New variant or Reported variant.
- `editing`: Today, or one earlier record by index.
- `today` / `records[i].evidence`: a map from criterion code to `Choice { strength, situation, reason }`. `situation` is a PVS1 guide id, not a sentence.
- `guide_open`: the one criterion whose guide is showing (Today only).
- `confirm`: the one pending question (clear, remove record, switch gene, open case, close the window), with `confirm_focus` holding the keyboard while it is open and the page root blocking Tab behind it.
- `gene_link`, `case_gene`, `gene` lookups: the gene decision, the gene actually checked, and the four answers.
- `next_record`: the next record number, so a removal cannot create two "Record 2"s.

Rules that are easy to break: an index in `Editing::Record` must always be `< records.len()`; a guided criterion in Today must have a `situation`; `has_case_data` includes the typed variant and gene, not only criteria.

## Recipes

### Add or change a clinical rule

1. Edit `rules/acmg-amp-points.toml`. Every criterion, guide, exclusive pair and tier needs a `source` that exists under `[[sources]]`.
2. If you add a field, add it to `RuleSetFile`/`Criterion` and validate it in `RuleSet::check` (fail at load, not at the first click).
3. Add a test with the published worked example in `classivar-core`.
4. Update the rule file's header note, `docs/ROADMAP.md`, and the "Rule content" section of `docs/ARCHITECTURE.md`.
5. If it can change a class, add a note to "Needs your decision" unless the source is unambiguous.

Strength caps are **cautious safeguards chosen for this program**, not published ACMG/ClinGen limits. Say so wherever you add one.

### Add a strength guide (a PVS1-style question)

Add `guide_source` and one or more `[[criteria.guide]]` entries. Each needs a stable `id` (saved with the case; keep it when rewording), a `short` label, `situation` text, and an optional `strength`; no `strength` means "does not apply". The loader checks the source, unique ids and texts, at least one answer, and that every offered strength is allowed for the criterion. The UI draws the guide from the rule file; no Rust change is needed.

### Add a data source

1. New module in `classivar-sources`; use `crate::get_ok` so timeouts, retries, size caps and the user-agent stay consistent.
2. Return `Fetched<T>` with the source name and UTC date, or a `SourceError`. Never turn a failure into an empty list.
3. Offline test on a saved sample response, plus an `#[ignore]` live test.
4. Add the endpoint, terms and freshness to `ARCHITECTURE.md`.

### Change the screen

1. State in `view.rs` and `view/helper_state.rs`, actions in `view/*.rs`, drawing in `view/panels/`. Work out what a value means in a plain function with a test, and keep each drawing function small: the Windows debug stack is the reason.
2. Use theme tokens (`cx.theme()`) for chrome and the checked pairs for evidence colours. Add a contrast test if you add a new pair.
3. Give every button a stable id and, when the label is a glyph or an abbreviation, an `accessibility_label`; give every text box an `aria_label`. The smoke script finds both by those names.
4. Run `scripts/gui-smoke.ps1` and click the new path.

## Debugging

- **App closes when a screen opens**: stack overflow. Check the function that draws it; `build.rs` already asks for 16 MB, but keep render functions small. Reproduce by clicking, not by tests.
- **A backtrace stops at a dependency**: dependencies build without debug info (`[profile.dev.package."*"]` in `Cargo.toml`, which is what keeps `target/` near 2 GB instead of 5). You still get the crate and the function, not the file and line. To step into one, comment that block out or narrow it to the crate name; `CARGO_PROFILE_DEV_DEBUG` cannot override a package rule.
- **Theme resets**: the preference is `%APPDATA%\ClassiVAR\settings.txt` on Windows, `~/.config/ClassiVAR/settings.txt` elsewhere. Delete it to force light.
- **A saved case will not open**: the file may be from a newer layout or use a criterion the current rules reject. The message names the reason; `case.rs` has the format and version.
- **A gene answer looks stale**: each lookup is generation-counted; starting a new check drops late answers. Answers are not saved with a case (the curator re-checks after opening).
- **A source test fails**: check the endpoint with the live test first; the parser is meant to fail loudly, never to return a shorter list.

## Review checklist

Before asking for review:

- [ ] `scripts/check.ps1` passes.
- [ ] `scripts/gui-smoke.ps1` passes if the screen changed; save screenshots of new states.
- [ ] New clinical content has a source in `[[sources]]`, a test, and a roadmap note.
- [ ] Docs that state counts, phases or behaviour are updated.
- [ ] No case file, `target/`, or screenshot is staged.
- [ ] New UI text is plain language, says what is unknown, and never implies clinical validation.

## Continuous integration

`.github/workflows/ci.yml` runs fmt (once), clippy, tests and build (each on Windows **and** macOS — both block a merge since the first green macOS build, run 42086149175), the browser app (lint with the size limits, unused code, tests, build, `npm audit` of what ships, and the offline browser tests) and `cargo audit` as separate jobs that run side by side, so a run takes as long as its slowest job. Only runs on `main` save the build cache; pull requests read it. `.github/workflows/live-sources.yml` runs the live source tests weekly. When GitHub has no free machine for a job (mostly a Mac), the job is cancelled before it starts; a no-checkout tail job in `ci.yml` and `release.yml` then dispatches `.github/workflows/retry-unstarted.yml` on `main` (skipping fork pull requests, where the token is read-only), which restarts the unstarted jobs up to three times and leaves a run with any other problem alone (`scripts/retry-unstarted.py`). Run [42086149175](https://github.com/Huthaifa-HajAhmad/ClassiVAR/actions/runs/42086149175) on 2026-11-05 was the first fully green run; put the newest green run URL in `docs/ROADMAP.md` under D3.

GitHub protects `main`: a change arrives through a pull request, and these `ci.yml` jobs must pass. When you rename a job, rename it in the "Default" ruleset too (Settings, Rules), or pull requests wait forever for the old name. An administrator can merge past a failed check. GitHub also reports vulnerable dependencies and refuses a push that holds a known kind of secret.
