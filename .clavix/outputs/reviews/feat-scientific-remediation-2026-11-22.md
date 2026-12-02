# PR Review Report

**Branch:** `feat/scientific-remediation` → `main` (all work uncommitted in the working tree)
**Files Changed:** 47 modified + 11 new, 1 deleted (722 insertions / 510 deletions)
**Review Criteria:** All-around (clinical/scientific integrity, correctness, accessibility, release security, standards, tests)
**Date:** 2026-11-22

---

## 📊 Executive Summary

| Dimension | Rating | Key Finding |
|-----------|--------|-------------|
| Clinical / scientific integrity | 🟢 GOOD | Rules untouched, UNVERIFIED status still shown with every class, no demo code left in the app, real ERepo fixtures verified |
| UI correctness & accessibility | 🔴 NEEDS WORK | A chosen ClinGen condition pill renders near-invisible text; long labels do not wrap as documented |
| Release & security | 🔴 NEEDS WORK | macOS signing path is dead code; matrix race can publish only one platform's installer |
| Standards & documentation | 🟡 FAIR | No encoding damage, no raw colours in views, sizes hold; a few stale design docs and template defects |
| Tests | 🟢 GOOD | Headless tests not weakened; new live round-trip test is strong; one test fixture crosses the condition guard |

**Overall Assessment:** Request Changes

No files were modified by this review. Test results quoted in the docs were not re-run; the code has not changed since that run.

---

## 🔍 Detailed Findings

### 🔴 Critical (Must Fix)

| ID | File | Line | Issue |
|:--:|:-----|:----:|:------|
| C1 | `crates/classivar/src/look.rs` | 178–180, 193 | `choice_pill` sets `.selected(chosen)` but `.active(theme.accent)` unconditionally and `.foreground(theme.background)` when chosen. GPUI Kit's **selected** state uses `colors.active` as the background (`gpui-component-0.9.1/src/button/button.rs:1316-1344`), so the chosen pill is `theme.background` text on `theme.accent`: `#eeede9` on `#e2e0da` (light, ~1.1:1) and `#0e0f11` on `#2a2e34` (dark, ~1.4:1). The intended ink fill from `.color(theme.foreground)` never appears. This is the core new "condition chosen" affordance and it breaks the project's WCAG rule. |
| C2 | `.github/workflows/release.yml` | 84–89, 108–110 | macOS signing is entirely non-functional. cargo-packager 0.11.8 gates signing on `config.macos().signing_identity`, which is only set from `[package.metadata.packager.macos].signing-identity` (`crates/classivar/Cargo.toml:55-56` sets only `minimum-system-version`). The crate contains **zero** occurrences of `APPLE_SIGNING_IDENTITY`; `APPLE_ID/PASSWORD/TEAM_ID` are read only inside the same `if let Some(identity)` block, so all four env vars are dead. `codesign/macos.rs:175-180` also needs `APPLE_CERTIFICATE` / `APPLE_CERTIFICATE_PASSWORD` in the build step's env — they are missing there. The "signed" warning at 108–110 is gated on secret presence, not on the actual signature, so it stays silent while artefacts are unsigned. `docs/RELEASE.md:58-61` claims the opposite. |

**Fixes:**
- C1: `.active(if chosen { theme.foreground } else { theme.accent })` in `choice_pill`; add a contrast test for both themes (per AGENTS.md).
- C2: add `signing-identity` to the packager metadata (or generate a `--config` file from the secret in CI), pass `APPLE_CERTIFICATE` / `APPLE_CERTIFICATE_PASSWORD` into the build step, delete the dead manual keychain step, and verify with `codesign --verify` / `spctl -a` instead of inferring from secrets.

### 🟠 Major (Should Fix)

| ID | File | Line | Issue |
|:--:|:-----|:----:|:------|
| M1 | `.github/workflows/release.yml` | 117–121 | Both matrix jobs run `gh release view … || gh release create …`. On a first tag push both can see "not found" and both call `create`; one fails and `bash -e` aborts that step, so one platform's installer is never uploaded. |
| M2 | `crates/classivar/src/view/real_case.rs` | 12–14, 69 | The two real panels name **different** conditions (MONDO:0007783 and MONDO:0100150) but both records set `condition: None`. The file comment admits the conditions were stripped so both can be compared with today; `headless.rs:56-75` turns on `comparison`, so the window tests draw the exact cross-condition verdict the project's non-negotiable forbids. The shipped app is correct (`condition.rs:101-106`); only the fixture is misleading. |
| M3 | `crates/classivar/src/view/panels/variant_card.rs` | 165–168 | A pill is "chosen" only when both the MONDO id **and** inheritance match. Changing the inheritance of an already-set condition (or a curation with an empty `disease_id`, which `use_curation` stores as `mondo: None`) makes the pill show as unselected although it supplied the current condition. |
| M4 | `.github/workflows/release.yml` | 65–80 | The manual Apple keychain import is dead code: cargo-packager creates its own `cargo-packager.keychain` from `APPLE_CERTIFICATE` / `PASSWORD`, and those are not passed to the build step. It will mislead whoever fixes C2. |

**Fixes:**
- M1: move release creation/upload into a single downstream job with `needs: package`; add a `concurrency` group.
- M2: give each record its real `Condition` and set `self.variant.condition` to the later panel's condition in `load_real_case`; keep a separate explicit test for the different-condition guard.
- M3: key "chosen" on the MONDO id alone, falling back to the disease name when the id is empty.
- M4: delete the step once C2 is fixed.

### 🟡 Minor (Nice to Fix)

| ID | File | Line | Issue |
|:--:|:-----|:----:|:------|
| N1 | `about.hbs` | 42, 60 | The `<a href>` template wraps its expressions in spaces, generating `href=" https://… \n"` in `THIRD-PARTY-LICENSES.html:66-67`; line 42 says "projects used in cargo-about" instead of ClassiVAR. |
| N2 | `scripts/third-party-notices.ps1` | 7–30 | `THIRD-PARTY-NOTICES.md` lists raw `cargo metadata` packages, including build/test-only crates (`embed-resource`, `criterion`, `proptest`), while the HTML correctly filters them (`about.toml:26-27`). |
| N3 | `crates/classivar-sources/src/allele_registry/tests.rs` | 184, 198 | `list[0]` / `again[0]` would panic on an empty `Found` list. Unreachable today because `read_reply` maps `[]` to `NotFound` (`allele_registry.rs:59-61`), so defensive only. |
| N4 | `docs/design/DESIGN.md` (3, 59), `docs/PRD.md` (8, 60), older `docs/ROADMAP.md` lines | — | Still describe the fictional opening example, the Learning switch and the practice shelf as current design, with no "removed 2026-11-22" note (unlike `design-brief.md:5`). |
| N5 | `.github/workflows/release.yml` | 95–99 | If no x64 `signtool.exe` is found, `$signtool` is null and `.FullName` throws an opaque error. |
| N6 | `.github/workflows/release.yml` | 119 | `--notes-file CHANGELOG.md` repeats the entire changelog for every future release. |
| N7 | `crates/classivar/src/view/panels/rail.rs` | 201–206; `scripts/gui-smoke.ps1` | Two stacked doc comments attach the wrong one to `mini_scale`; the smoke-script comment at line 708 describes a check that actually happens at 719–723. |
| N8 | `THIRD-PARTY-NOTICES.md` | — | Script writes CRLF/UTF-8-BOM with `Set-Content -Encoding utf8` on Windows PowerShell, producing a git "CRLF will be replaced by LF" warning. |
| N9 | `crates/classivar/src/look.rs` | 171–174, 183 | Doc says a long pill label wraps, but GPUI Kit renders `.label()` with `.whitespace_nowrap().text_ellipsis()` (`button.rs:796-803`); long ClinGen labels are truncated. Either pass the label as a child `div` with `.whitespace_normal()` or drop the claim. |

### ✅ Positive Notes

- Clinical rules (`rules/*.toml`) and the ERepo snapshot are untouched; `status` stays UNVERIFIED and every class still carries the status pill and rule version (`describe.rs:105`, `picture.rs:65,152`).
- Every reference to the demo is gone from the app (`load_example`, `LoadExample`, `self.example`, `self.learning`, `welcome-example`; the only remaining hit is the intentional "is_none" assertion in `headless.rs:242`). The opening screen draws the empty grey dial and says no class is shown until a criterion is chosen.
- `identity_view` shows only registry data, de-duplicates the lead name from the build rows, and handles absent data honestly (`identity_card.rs:24-53`; pinned by `variant_card.rs:288-308`).
- The new live ERepo test is well built: ≥20 panels, 3× retry/backoff from the shared client, aggregated failures, round-trip allele-id check; the RYR1 fixture's criteria/classes match the dated snapshot exactly.
- Headless tests were migrated, not weakened: PM5→PS4 and 4→5 match the new fixture; the scroll reset is a robustness fix; demo-only tests were removed and the opening-screen test inverted correctly. Keyboard tests still verify the two-answer focus trap, Enter and Escape.
- Theme switch ids/labels/toggle state and smoke expectations agree; gpui-kit `.toggled()` maps to UIA `TogglePattern` as the script expects. Width math has a unit test for the maximized case; no raw `rgb()` in view files; new functions are under 50 lines and production code sections under 300.
- Cargo-packager metadata keys are all valid for 0.11.8; Windows signing genuinely works; artifact globs match real output; checkout is SHA-pinned and no secret is echoed.
- No mojibake in the working tree (`â€`, `Â`, `Γ` appear only in AGENTS.md/ROADMAP as documentation of a past mistake). `THIRD-PARTY-LICENSES.html` is complete (619 KB, 124 license entries).

---

## 💡 Recommendations

1. **Immediate (before commit/release):** fix C1 (unreadable chosen pill) and C2 (macOS signing), then re-check both themes in the real window. Neither is covered by the current tests.
2. **Before merge:** fix M1 (release race) and M2 (real conditions in the test fixture); remove the dead keychain step (M4) and correct pill selection (M3).
3. **Consider:** the minor items — license HTML template, inventory filtering, defensive indexing, stale design docs, signtool guard, changelog-scoped notes, comment placement and script encoding.
4. **Release still needs, as already documented:** signing certificates configured *and verified*, a clean-machine install by a person, and the human rule review (UNVERIFIED stays).
