# PR Review Report

**Branch:** `feat/guided-facts-and-fixes` → `HEAD`
**Scope:** current working tree, including untracked files; clinical rule files were not changed
**Files Changed:** 57 (46 tracked modifications + 11 new files)
**Review Criteria:** Security, Architecture, Standards, Performance, Testing, all-around full review
**Date:** 2026-12-04

---

## 📊 Executive Summary

| Dimension | Rating | Key Finding |
|-----------|--------|-------------|
| Security | 🟢 GOOD | No secrets, unsafe input execution, privilege expansion, or clinical-data mutation; preferences are separate from cases and rules. |
| Architecture | 🟢 GOOD | One shared `Appearance`, typed preferences, a single reusable Settings window, and no view-layer storage bypass. |
| Standards | 🟡 FAIR | Structure, accessibility, and size limits are respected; a few comments/robustness details need cleanup. |
| Performance | 🟢 GOOD | Settings updates use targeted notifications/refreshes; no new I/O or clinical recomputation beyond redrawing. |
| Testing | 🟢 GOOD | Full offline merge gate passes; native GPUI rendering is tested headlessly, but real desktop smoke testing remains pending. |

**Overall Assessment:** **Approve with Minor Changes**

---

## 🔍 Detailed Findings

### 🔴 Critical (Must Fix)

No critical issues found.

### 🟠 Major (Should Fix)

No major issues found.

### 🟡 Minor (Nice to Fix)

| ID | File | Line | Issue |
|:--:|:-----|:----:|:------|
| N1 | `crates/classivar/src/settings/preferences.rs` | 93 | `PanelWidth::review_width` calls `.clamp(340., available - 436.)` without proving `available - 436. >= 340.`. `f32::clamp` panics when `min > max`. Current `measure_stage` callers constrain inputs, but this is a `pub` helper. Clamp the upper bound to at least `340.`, or return a safe width, and add a narrow-window test. |
| N2 | `crates/classivar/src/settings_window.rs` | 134 | `render` uses `cx.global::<Appearance>()`, while `settings::current` deliberately tolerates an absent global and `settings::update` initializes it. Production currently initializes before opening Settings, but `open` itself does not enforce that invariant. Call `settings::initialize(cx)` in `open`, or use `try_global`, and add a bare-app `open` test. |
| N3 | `crates/classivar/src/settings/runtime.rs` | 59 | `persist` returns `Result`, but `path.parent().expect("the preference path has a parent")` can still panic for a parentless/empty path. Current `settings_file()` constructs a safe `ClassiVAR/settings.txt` path; nevertheless `ok_or(...)?` would make the `Result` boundary truthful. |
| N4 | `crates/classivar/src/look.rs` | 5; 119; 153 | Comments are stale after font/spacing changes. Module text still says JetBrains Mono always/system font, `eyebrow` says monospaced but uses the interface font, and `figure` says `size` pixels although it uses `rems(size / 16.)` and scales. Update docs to match actual fonts and sizing. |

### ✅ Positive Notes

- `Preferences` uses typed choices, rejects unknown values with safe defaults, preserves unrelated keys, and never stores appearance in clinical case files (`crates/classivar/src/settings/preferences.rs:97-139`).
- `settings::update` applies in-memory changes even when persistence fails and surfaces `save_error` in Settings (`crates/classivar/src/settings/runtime.rs:39-50`).
- Theme reset restores the original `NumberFont::Original`, retaining JetBrains Mono on the dial and IBM Plex Mono for ordinary codes; explicit Plex/JetBrains choices apply consistently (`crates/classivar/src/settings/preferences.rs:20-47`).
- Settings reuses one window, updates rules for the originating workbench, restores/maintains focus, closes only its own window on Escape, and applies appearance across workbenches (`crates/classivar/src/settings_window.rs:44-84`; `crates/classivar/src/settings_window/tests.rs`).
- New buttons have stable ids and visible labels; segmented choices also expose accessibility labels (`crates/classivar/src/settings_window/appearance.rs:66-92`; `crates/classivar/src/view/panels/top.rs:89-102`).
- `UNVERIFIED rules vX`, rule id, and review status remain visible; reset appearance does not change evidence or classifications (`crates/classivar/src/settings_window/information.rs:17-32`; `crates/classivar/src/view/ui_tests/settings.rs`).
- Bundled-license discovery checks packaged locations and has a debug fallback (`crates/classivar/src/settings_window/licenses.rs`); `cargo-packager` includes `THIRD-PARTY-LICENSES.html` (`crates/classivar/Cargo.toml:43-49`).
- No raw `rgb(...)` was added to view files; semantic theme colors remain unchanged. No new clinical rule or sign-off change is present.
- Changed files respect the 300-line file limit, 50-line function guidance, and no-layer-violation rules; `cargo clippy --workspace --all-targets --locked -- -D warnings` passes.
- Large-text support is not just cosmetic: font scaling, density, panel width, compact layout, label fitting, and chart layouts were updated with headless tests at small and large sizes (`crates/classivar/src/view/panels/point_axis.rs`, `track.rs`, `dial.rs`, `timeline.rs`, `column`, `panels.rs`).

---

## 💡 Recommendations

1. **Immediate:** none required for correctness; no critical or major issues found.
2. **Before merge:** address N1-N3 or explicitly record them as accepted limitations; update stale comments in N4.
3. **Consider:** clear transient Settings notices when resetting appearance, and clarify system-open failure behavior if the GPUI API exposes a result in a later version.
4. **Verification:** run `scripts/gui-smoke.ps1` only after confirming the machine is free; separately inspect Light/Dark at 1240×900/960×600 and largest text, and verify installed-package license opening on Windows and macOS. Nine live-service tests are intentionally ignored by the offline gate.

## Automated Verification

Command run against the reviewed working tree:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check.ps1
```

Result: **All checks passed** — formatting, workspace Clippy with warnings denied, offline tests, workspace build, and release check.

| Crate/test target | Passed | Failed | Ignored |
|---|---:|---:|---:|
| `classivar` | 311 | 0 | 0 |
| `classivar-core` | 224 | 0 | 0 |
| `classivar-core` second target | 2 | 0 | 0 |
| `classivar-core` doc/additional target | 13 | 0 | 0 |
| `classivar-sources` | 45 | 0 | 9 |
| Doc tests | 0 | 0 | 0 |
| **Total** | **595** | **0** | **9** |

`git diff --check` also passed. `git diff --name-only` plus `git ls-files --others --exclude-standard` identified 57 changed paths in the reviewed snapshot. No source files were modified by this review; only this report was saved.

## Follow-up (2026-12-04)

All four minor findings were fixed after this review, with a test for each:

- **N1:** `PanelWidth::review_width` caps the upper clamp bound at 340 px, so `f32::clamp` cannot receive `min > max`. `a_rail_that_leaves_no_room_still_gives_a_finite_sheet_width` covers the former panic case.
- **N2:** `SettingsWindow::render` reads `Appearance` with `try_global`. `settings_opens_and_draws_before_appearance_is_initialized` opens and draws Settings on a bare app.
- **N3:** `persist` returns an error for a parentless path instead of calling `expect`. `a_path_without_a_folder_reports_failure_instead_of_panicking` covers it.
- **N4:** the stale font and sizing comments in `look.rs` now describe the interface font, the dial font, and rem scaling.

Additional cleanup found during the follow-up: `docs/ARCHITECTURE.md` still reported 559 tests and 283 desktop tests, now 598 and 314; the new prototype token indentation was corrected.

Re-run after the fixes: `scripts/check.ps1` passed with **314 desktop tests, 598 total, 0 failures, 9 live-service tests ignored**.
