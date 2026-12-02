# PR Review Report

**Branch:** working tree (uncommitted session changes, base `16df84b`) → local
**Files Changed:** 62 (934 insertions / 393 deletions) + 13 new files
**Review Criteria:** All-around — clinical integrity, correctness, architecture, accessibility, standards, tests
**Date:** 2026-12-02
**Scope:** this session/thread only. Analysis only; no code was modified.

---

## 📊 Executive Summary

| Dimension | Rating | Key Finding |
|-----------|--------|-------------|
| Clinical / scientific integrity | 🟢 GOOD | PM2, BP4 and the BA1 exception change each have a source, tests, sign-off, ROADMAP decision and regenerated packet; earlier records are still `AsRecorded`. |
| Correctness | 🟡 FAIR | Review-summary state cells always use the pathogenic hue, including benign groups; Escape does not close every transient panel. |
| Architecture | 🟢 GOOD | `TodayLimits` consolidates the gene link and BA1 exception across score, rail and comparison; a new test keeps HTTP/rule parsing out of `view/`. |
| Accessibility | 🟡 FAIR | The new "Apply/Guide/Remove PM1" label is not in the accessible name; summary cells rely on colour. |
| Standards / docs | 🟡 FAIR | Engine test count is stale; one section-head parameter is now dead; fonts are set in one theme path but not the other. |
| Verification | 🟠 NEEDS WORK | The merge gate is green, but the smoke script's new BP4 expectations were never run. |

**Overall Assessment:** Request Changes (2 should-fix items; no critical issues).

Verification basis: `scripts/check.ps1` exit 0 — app 295, engine 223 (+2 benchmark, +13 guided), sources 45 offline (9 live ignored). No smoke run in this review (it takes over the mouse/keyboard).

---

## 🔍 Detailed Findings

### 🔴 Critical (Must Fix)

None. No invariant is broken: withheld classes stay withheld, the status pill travels with every class, old records are not repaired, and failed lookups still fail loudly.

### 🟠 Major (Should Fix)

| ID | File | Line | Issue |
|:--:|:-----|:----:|:------|
| M1 | `crates/classivar/src/view/panels/review_summary.rs` | 127 | `self.summary_group` passes `Direction::Pathogenic` to `state_cell` for **every** state group. `state_cell` (`guided/row.rs:82`) paints `ReviewState::Applied` with `direction_colour(direction)`, so applied benign evidence (BA1, BS1, BP4, …) is shown with the pathogenic hue in the review summary. Colour is a meaning channel in this app (`AGENTS.md`); a group mixes directions, so either drop the cell from group heads, use a neutral token, or split groups by direction. |
| M2 | `scripts/gui-smoke.ps1` | 437–456 (new BP4 expectations) | The smoke script now expects `Replace PP3 with BP4 Strong` for REVEL 0.01 and a pushed-to-Strong BP7 reason flow, but it was **not re-run** after those rule changes. `docs/ROADMAP.md:13` states this. The layout smoke pass happened earlier, so these exact assertions are unverified; run it with the machine free before merge. |

### 🟡 Minor (Nice to Fix)

| ID | File | Line | Issue |
|:--:|:-----|:----:|:------|
| N1 | `docs/ARCHITECTURE.md` | 184 | "engine 216 unit tests" is stale; the gate just ran 223. App 295 is correct. |
| N2 | `crates/classivar/src/look.rs` | 143 | `section_head(_label, title, _cx)` now ignores its label, so every explanation section silently loses its kicker. The single caller (`panels.rs:265`) still passes one. Either render it or remove the parameter and update the caller; as written it is a dead argument and a hierarchy change with no note. |
| N3 | `crates/classivar/src/view/panels/criterion_row.rs` | 99–113 | In review mode the visible label became "Apply PM1" / "Guide PM1" / "Remove PM1", but `accessibility_label` is still `"PM1: <title> (<state>)"`. A screen-reader user does not hear the action the button performs. Include the verb in the accessible name. |
| N4 | `crates/classivar/src/view/actions.rs` (97–101) and `case_context.rs` (39–44) | — | Escape closes `case_open` and `summary` but not `history_open` or `table_open`; opening Case details calls `close_pages()` but does not close `history_open`. A page can therefore stay behind another page. Low impact — the Back buttons work. |
| N5 | `crates/classivar/src/view/layering.rs` | 27–55, 68 | The drift guard is a text scan: `#[cfg(test)]` must be exactly on its own line, and `files.len() > 50` assumes the directory path. A reformat or a file move could silently reduce coverage. Consider a source-file test that also asserts the count of files scanned is stable. |
| N6 | `crates/classivar/src/theme.rs` (39–42) vs `view/actions.rs` (324–330) | — | `apply_theme_set` sets `theme.font_family`/`mono_font_family`, but the in-app light/dark switch calls `Theme::change` directly and bypasses it. Today every ClassiVAR view sets its font explicitly, so no visible regression, but kit-drawn controls would use different fonts across startup vs toggle. Set the fonts in one place used by both paths. |

### ✅ Positive Notes

- `TodayLimits` (`assess/ba1_exception.rs:43-68`) is a clean way to carry the gene link and BA1 exception into the assessment, the rail and the comparison without duplicating the rule; a lab's record stays `AsRecorded`.
- `Assessment::class()` withholds when `ba1_excluded()`, and the hero, verdict hint and UI test all say why — no invented class.
- PM2 Supporting, BP4 Strong and the BA1 exception each have a cited source, a test, an updated sign-off, a ROADMAP decision and a regenerated review packet. The ERepo benchmark is explicitly unchanged because panel evidence is scored as recorded.
- The dedicated `page_scroll` handle fixes the real "page opens half-way down" bug, with a headless regression test that also checks Back restores the list position.
- The new layering test, the file/directory moves and the three helper-function splits are mechanical and preserve tests.
- New buttons have stable ids and visible labels; no raw `rgb(...)` appears in any view file; bundled fonts carry their licences and the prototype tokens were updated in both places.
- Merge gate is fully green (see verification basis above).

---

## 💡 Recommendations

1. **Immediate (before merge):** fix M1 (neutral/direction-correct summary cells). Re-run `scripts/gui-smoke.ps1` for M2 with the machine free — the user was asked to watch it, so coordinate rather than running unattended.
2. **Before merge:** correct the stale engine count (N1). Decide explicitly on N2 (drop or show section kickers) and add the action verb to the criterion button's accessible name (N3).
3. **Consider:** N4–N6; a real-window check of the new typography at 960×600 in both themes (the smoke run predates the font change), and a hand pass of Save/Open and keyboard-only use, already listed as open in `ROADMAP.md`.
