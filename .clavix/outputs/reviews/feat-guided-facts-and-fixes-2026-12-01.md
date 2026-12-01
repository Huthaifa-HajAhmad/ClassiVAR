# PR Review Report

**Branch:** `feat/guided-facts-and-fixes` → current working tree (including uncommitted changes)
**Review target:** full repository and current changes
**Review criteria:** correctness, clinical safety invariants, security/privacy, architecture, standards, performance, testing, documentation
**Date:** 2026-12-01

---

## Executive Summary

| Dimension | Rating | Key finding |
|---|---|---|
| Clinical correctness | 🔴 NEEDS WORK | `carry_forward` can upgrade a weaker earlier strength to the highest allowed strength; `BP7`'s `levels` gap is not handled safely. |
| Variant identity | 🔴 NEEDS WORK | A stale `VariantIdentity` can survive rechecking and can drive ClinVar import and case saving. |
| Rule-file integrity | 🟠 FAIR | Reviewed-rule and sign-off checks are incomplete; unknown keys and invalid post-load mutation are possible. |
| Saved-case integrity | 🟠 FAIR | Case validation leaves date/source fields and applied-field sizes incomplete; unsaved-work detection omits persisted fields. |
| Security/privacy | 🟢 GOOD | Local case data is not sent on lookups; network responses are capped and failures are not treated as empty results. |
| Architecture/testing | 🟢 GOOD | Core is pure, scoring safeguards are strong, guided review never counts hints, async gene lookups reject stale results, and tests are extensive. |
| Documentation | 🟡 FAIR | Several docs still describe removed features, stale test counts, old case layout, and ClinVar/ClinGen state. |

**Overall assessment:** Request Changes.

---

## Critical

### C1. Copying an earlier record can upgrade evidence

**Files:** [crates/classivar/src/view/evidence.rs:41](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/evidence.rs:41), [crates/classivar-core/src/rules/criterion.rs:73](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/criterion.rs:73), [crates/classivar-core/src/rules/criterion.rs:93](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/criterion.rs:93), [rules/acmg-amp-points.toml:1058](C:/Users/HSA19/ClassiVAR/rules/acmg-amp-points.toml:1058)

`carry_forward` replaces every strength not in `allowed_strengths` with `allowed.last()`. That is correct for strengths above today's ceiling, but not for a weaker strength excluded by a gap in `levels`. It also records every replacement as `Change::Lowered`.

The built-in `BP7` has `levels = ["supporting", "strong"]`. `recorded_strengths` ignores `levels`, so an earlier `BP7` at `Moderate` is accepted as recorded evidence. `start_from_latest` then calls `carry_forward`; `Moderate` is not allowed today, so the code selects `Strong`, which is **stronger** than the recorded evidence. This contradicts `start_from_latest must lower copied strengths to today's limits` and can alter a class upward without explicit curator action.

**Fix:** preserve `levels` semantics and never replace a strength with a stronger one. Choose the greatest allowed strength not stronger than the input, or keep the original weaker value when it cannot be represented; report the actual adjustment. Reject `max_strength` combinations that cannot produce a valid ladder. Add regressions for `BP7` `Moderate → Supporting`, `BP7` `Strong → Strong`, `BP7` `Supporting → Supporting`, and a weak strength in a custom gapped `levels` list.

### C2. Stale variant identity can feed ClinVar import and case output

**Files:** [crates/classivar/src/view/variant.rs:82](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/variant.rs:82), [crates/classivar/src/view/variant.rs:107](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/variant.rs:107), [crates/classivar/src/view/variant.rs:127](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/variant.rs:127), [crates/classivar/src/view/variant.rs:226](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/variant.rs:226), [crates/classivar/src/view/case_io.rs:47](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/case_io.rs:47)

`check_variant` does not clear `identity`. `start_registry_lookup` does not clear it. `finish_registry_lookup` only replaces it for `Found::Found([only])`; invalid input, `NotFound`, an empty result, multiple alleles, and errors leave the old identity in place. `clinvar_variation_id` then reads that stale identity, and `case_file` saves it without checking `checked_text == variant_name`. The UI can show “The variant box changed since this check,” while `Import labs from ClinVar` still uses the old VCV and `changed` is not consulted. This conflicts with `A variant is never guessed`, `several alleles wait for a choice`, and `the saved identity is what the Allele Registry returned`.

**Fix:** clear identity at check start and for every non-single result/error; invalidate `clinvar`; only save/import when `checked_text` matches the current normalized variant and the identity came from the current successful check or explicit `choose_identity`. Capture a `lookup_id` for ClinVar and discard stale `finish_clinvar_import` results. Add async regressions for variant edit → recheck `NotFound`, edit → recheck `NotFound`, edit → multiple alleles, invalid notation, reset, and case change during import.

### C3. “Reviewed” does not require a successful human verdict

**Files:** [crates/classivar-core/src/rules/review.rs:121](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/review.rs:121), [crates/classivar-core/src/rules/review.rs:142](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/review.rs:142), [crates/classivar-core/src/rules/check.rs:93](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/check.rs:93), [crates/classivar/src/rule_file.rs:22](C:/Users/HSA19/ClassiVAR/crates/classivar/src/rule_file.rs:22)

`check_review` verifies reviewer name and date. `check_signoffs` then requires every review item, but its `human` check only checks `kind == "human"`. `VERDICTS` permits `not checked`, `disagrees`, and `corrected`, so a human `kind=human verdict=not checked` or `kind=human verdict=disagrees` satisfies “human sign-off on every entry.” `reviewed` can therefore be displayed without a successful review. `RuleSet::parse` itself also returns `Reviewed` without calling `check_signoffs`; only `read_rule_file` adds that check.

**Fix:** require human reviewers and a successful verdict appropriate for the item; reject `not checked` and `disagrees` for `reviewed`; reject duplicate/conflicting signoffs; keep `checked_against`/note requirements explicit. At the API level, make reviewed construction require signoffs or expose only a separate `parse_unsigned` constructor. Add tests for human `not checked`, human `disagrees`, AI-only, missing, unknown-item, and direct `RuleSet::parse` cases.

---

## Major

### M1. Rule files have no unknown-key or post-validation safety boundary

**Files:** [crates/classivar-core/src/rules/mod.rs:47](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/mod.rs:47), [crates/classivar-core/src/rules/criterion.rs:32](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/criterion.rs:32), [crates/classivar-core/src/rules/mod.rs:108](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/mod.rs:108), [crates/classivar-core/src/rules/mod.rs:232](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/mod.rs:232)

`RuleSetFile` and `Criterion` do not use `deny_unknown_fields`. A misspelling such as `max_strenth`, `discouraged`, `levels`, `guide`, or an unknown rule table is silently ignored, potentially weakening a clinical rule. `Criterion::allowed_strengths` returns `levels` without applying `max_strength`, and `check_criterion` validates `max_strength` independently. `RuleSet` fields are public; `check` runs once at construction, and `check` is private, so later mutation can produce an unchecked `RuleSet` while `rules_tag` still displays its status.

**Fix:** deny unknown fields recursively, define and test `max_strength` + `levels` interaction, re-run validation after mutation, and consider private fields with a checked `RuleSetBuilder`. Preserve backwards-compatible optional fields explicitly. The built-in `UNVERIFIED` status must remain impossible to hide.

### M2. `CaseFile::check` is not complete field validation

**Files:** [crates/classivar-core/src/case.rs:151](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/case.rs:151), [crates/classivar-core/src/case.rs:184](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/case.rs:184), [crates/classivar-core/src/case.rs:240](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/case.rs:240), [crates/classivar-core/src/condition.rs:96](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/condition.rs:96), [crates/classivar/src/view/case_io.rs:25](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/case_io.rs:25), [crates/classivar-core/src/assess/mod.rs:24](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/assess/mod.rs:24)

Serde is permissive. `CaseFile::check` does not cap `RuleSetRef`, `Applied.code`, `situation`, `gene_level`, `reason` bounds are checked but not all surrounding fields, `gene`, or `format`, in every public path; it does not require `saved_on` to be a real `YYYY-MM-DD`; `RecordSource.last_evaluated`/`imported_on` are length-checked but not calendar-validated; `RecordSource.accession` and `last_evaluated` are not capped in the ClinVar conversion; and `Condition.mondo` is only length-checked, not validated or normalized. `SavedDate::Year` clamps to `MIN_YEAR..=MAX_YEAR`, while exact `ReportDate` values are not range-checked, and `ReportDate::from_evaluation` uses year zero internally even though `known_year` treats it as unknown. `MAX_RECORDS` is checked only after parsing every record. `read_case_file` applies a 4 MB limit in the app, but `CaseFile::from_json` itself has no input-size cap.

The project claims caps field lengths, record count, source validity, and no invented source metadata. Valid app-generated cases are safe, but malformed or hostile case files have weaker guarantees than documented.

**Fix:** centralize `validate_case`, add `deny_unknown_fields`, validate format/version/rule references/gene shape/all strings, require real calendar dates or explicit unknown, normalize or reject empty/foreign MONDO ids, enforce date-range policy consistently, bound input bytes before parsing, and test direct `CaseFile::from_json` callers as well as `read_case_file`.

### M3. Unsaved-work detection omits persisted state

**Files:** [crates/classivar/src/view/actions.rs:13](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/actions.rs:13), [crates/classivar/src/view/unsaved.rs:52](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/unsaved.rs:52), [crates/classivar/src/view/unsaved.rs:84](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/unsaved.rs:84), [crates/classivar/src/view/case_io.rs:37](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/case_io.rs:37), [crates/classivar/src/view/case_io.rs:231](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/case_io.rs:231)

For a never-saved case, `would_lose_work` uses `has_case_data`, but that only checks today, review, records, variant, gene-link, and typed gene. It misses `variant.condition`, `identity`, `case_gene`, `latest_choice`, mode, and other persisted state. A user can enter a condition or accept a checked identity without adding evidence and close without warning. `clear_case` documentation says everything is removed, but `case_gene`, `mode`, `guided`, `sources_for`, and related state are not reset there; `Confirm::ClearCase` separately clears `case_gene`. `Confirm::StartFromLatest` says “latest record” although `start_from_latest` uses `selected_latest`, which can be a manually selected report.

**Fix:** derive `has_case_data` from `case_file()` versus a canonical empty `CaseFile`, or include every persisted field. Make `clear_case` reset the entire state and share that constructor with `Workbench::new`. Correct wording to “selected report.”

### M4. ClinVar evaluation dates are not normalized before sorting

**Files:** [crates/classivar-sources/src/clinvar.rs:45](C:/Users/HSA19/ClassiVAR/crates/classivar-sources/src/clinvar.rs:45), [crates/classivar-sources/src/clinvar.rs:90](C:/Users/HSA19/ClassiVAR/crates/classivar-sources/src/clinvar.rs:90), [crates/classivar/src/view/clinvar_records.rs:33](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/clinvar_records.rs:33), [crates/classivar/src/view/clinvar_records.rs:50](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/clinvar_records.rs:50)

`ClinVar` stores raw `DateLastEvaluated`; no `is_calendar_date` check is applied. `import_plan` sorts `fresh` by raw `Option<String>` descending before truncating to `room`. `ReportDate::from_evaluation` later maps invalid dates to unknown. Thus a malformed date string that sorts lexically after a valid ISO date (for example `9999-99-99`) can sort ahead of it, consuming a limited slot while producing an unknown-date record; an empty string sorts last. Invalid source dates should be rejected or explicitly treated as unknown, not treated as newer. `record.source.last_evaluated` can retain invalid text.

**Fix:** parse/normalize once into `ReportDate`, reject malformed source values or map them to unknown, sort valid dates descending and unknown last with stable tie-breaking, truncate after normalization, and preserve the raw source separately only when explicitly shown. Add order-independence and room-cutoff tests.

### M5. Async source invalidation is incomplete

**Files:** [crates/classivar/src/view/gene.rs:8](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/gene.rs:8), [crates/classivar/src/view/gene.rs:38](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/gene.rs:38), [crates/classivar/src/view/watchers.rs:65](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/watchers.rs:65), [crates/classivar/src/view/case_io.rs:243](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/case_io.rs:243)

Gene checks use `lookup_id`, but ClinVar import has no equivalent `clinvar_id`. `reset_variant`, `clear_case`, `apply_case`, `choose_identity`, and a new import do not explicitly invalidate `finish_clinvar_import`. `watch_close` uses `this.update(...).unwrap_or(true)`, so an update error closes the window rather than failing safe. The comment “four sources” in `gene.rs` is also stale; five sources are launched. See C2 for stale identity.

**Fix:** introduce a `clinvar_id`, reject stale results, cancel/drain tasks, reset `clinvar` on relevant edits, and return `false` on failed close-state evaluation. Add regressions for reset/case change/gene change during ClinVar import. `unwrap_or_else`/error reporting is preferable to silently swallowing update failures elsewhere too.

### M6. CSpec has no offline contract tests or output validation

**Files:** [crates/classivar-sources/src/cspec.rs:1](C:/Users/HSA19/ClassiVAR/crates/classivar-sources/src/cspec.rs:1), [crates/classivar/src/view/panels/gene_drawer.rs:74](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/panels/gene_drawer.rs:74)

`ClinGen CSpec` is called five-source parallel gene checking and displayed with released specifications, but `cspec.rs` has only an ignored live test. There are no fixture tests for 404, released filtering, `current`, missing docs, batches, extra docs, empty version, or source shape. `spec.id` and `spec.version` are inserted into an opened URL without percent-encoding; `spec.id` is only equality-checked against a remote-provided requested id. `Specification` fields are not bounded. `Specification` output is not tested for “failed lookup ≠ empty.”

**Fix:** add offline fixtures covering the documented 404 exactly, non-200s, malformed JSON, missing/extra docs, non-released states, batching, empty genes, and gene mismatch; validate identifiers/version; percent-encode URL components; cap strings; show `Lookup::Failed` distinctly (it already is).

### M7. Latest-report wording and `Reevaluation` contract disagree

**Files:** [crates/classivar-core/src/reevaluate.rs:115](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/reevaluate.rs:115), [crates/classivar-core/src/reevaluate.rs:133](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/reevaluate.rs:133), [crates/classivar-core/src/reevaluate.rs:151](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/reevaluate.rs:151), [crates/classivar/src/view/panels/records.rs:59](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/panels/records.rs:59)

`latest_index` documentation says latest year with ties entered last, and `oldest_first` says it uses the same rule. Current `latest_candidates` returns all non-dominated reports, `reevaluate_in` selects only when exactly one candidate, and explicit `reevaluate_selected` accepts a chosen index. Ambiguous/unknown dates require selection. `timeline` sorts by `ReportDate`, not the same “entered last” tie rule. This can mislead API users and users reading ordering.

**Fix:** document `latest_candidates`, explicit selection, unknown dates, and tie rules; share one ordering/comparator between timeline and latest logic; correct `Confirm::StartFromLatest` wording. Do not silently pick a latest report on ties.

### M8. Documentation has significant drift

**Files:** [docs/ARCHITECTURE.md](C:/Users/HSA19/ClassiVAR/docs/ARCHITECTURE.md), [docs/ROADMAP.md](C:/Users/HSA19/ClassiVAR/docs/ROADMAP.md), [docs/PRD.md](C:/Users/HSA19/ClassiVAR/docs/PRD.md), [docs/MVP.md](C:/Users/HSA19/ClassiVAR/docs/MVP.md), [crates/classivar-core/src/rules/criterion.rs:86](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/rules/criterion.rs:86)

`ARCHITECTURE` has a `layout 1` optional-additions comment despite `CASE_FORMAT=2`; says ClinVar will be added in its planned-source discussion despite ClinVar already being implemented; says `ClinVar` is not built in older implementation-plan history; says planned crates not created though sources exists; has stale counts and contains both current `CASE_FORMAT=2` text and older layout language. `ROADMAP` still says no ClinVar import, fictional examples, old `unique_situation_for` paths, old test counts, and contradictory UI claims. `PRD` retains removed teaching/practice scope and says no patient identifiers while actual cases can contain sensitive free text; `MVP` has stale format/scope language. `Criterion::recorded_strengths` says it matches `allowed_strengths` without max, but `levels` is ignored. `clear_case` docs overstate reset. `gene.rs` says four sources. `docs/PRD` privacy should precisely match network behavior and warn not to put patient identifiers in variant/reason fields; local does not mean non-sensitive.

**Fix:** generate test counts or remove them; align `CASE_FORMAT`, guided semantics, ClinGen/ClinVar/CSpec state, no-fictional-case, no-teaching, scope, privacy, latest-report selection, `ReportDate`, and `RuleSet` review requirements with code.

---

## Positive notes

- `Assessment::class_before_gene_limit` withholds class on no evidence, contradictions, both-sides conflict, and combined-limit overuse; `in_gene_of_uncertain_significance` preserves points while lowering pathogenic class; BA1 stand-alone handling is explicit. See [crates/classivar-core/src/assess/mod.rs:182](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/assess/mod.rs:182).
- Guided review keeps facts and hints separate from evidence; `count_today` centralizes evidence insertion, removes decisions, handles replacement/keep carefully, and `CaseReview` rejects counted + decision conflicts. See [crates/classivar/src/view/guided.rs:74](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/guided.rs:74).
- `Condition::compare` only marks `Different` for two different MONDO ids; names can prove sameness, not difference; known-different records are excluded from copy/latest. See [crates/classivar-core/src/condition.rs:96](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/condition.rs:96).
- `carry_forward` rejects unknown guide/gene-level answers, never guesses ambiguous `PVS1`, preserves unique answers, drops reasons on strength lowering, and reports adjustments. See [crates/classivar/src/view/evidence.rs:41](C:/Users/HSA19/ClassiVAR/crates/classivar/src/view/evidence.rs:41).
- Case reading is versioned, checked once, scored with `Counting::AsRecorded`, field-limited, `MAX_RECORDS`-limited in app use, and saving rechecks before writing. `UNVERIFIED rules vX` is preserved. See [crates/classivar-core/src/case.rs:151](C:/Users/HSA19/ClassiVAR/crates/classivar-core/src/case.rs:151).
- `read_rule_file` applies size caps, `RuleSet::parse`, and `check_signoffs`; `read_case_file` uses background work, size caps, and no UI-thread blocking. See [crates/classivar/src/rule_file.rs:13](C:/Users/HSA19/ClassiVAR/crates/classivar/src/rule_file.rs:13).
- Network calls use `check_symbol`, `get`/`get_ok`, HTTPS, `User-Agent`, timeouts, retry/backoff, size caps, strict source-shape checks, same-host pagination checks, background execution, and `lookup_id` rejection of stale **gene** results. See [crates/classivar-sources/src/lib.rs:69](C:/Users/HSA19/ClassiVAR/crates/classivar-sources/src/lib.rs:69).
- Privacy boundary is reasonably narrow: case notes/lab history remain local; only gene symbol, variant/query, or numeric VCV id is sent to public sources; no secrets or patient fields are introduced by the reviewed code. See [docs/PRD.md:73](C:/Users/HSA19/ClassiVAR/docs/PRD.md:73).
- UI has stable ids, visible labels/accessible names, `aria_label`, keyboard/focus tests, light/dark contrast checks, reduced-motion-aware views, scrolling at minimum size, and no raw color in views. See `crates/classivar/src/view/panels/`, `look.rs`, `design.rs`, `headless*.rs`.
- Pure layout logic and real GPUI headless tests complement engine tests; no clinical rule changed. `crash_log` caps output and panic output is separate from case persistence.

---

## Verification

- `powershell -ExecutionPolicy Bypass -File scripts/check.ps1`: **passed**.
  - `cargo fmt --all --check`
  - `cargo clippy --workspace --all-targets --locked -- -D warnings`
  - `cargo test --workspace --locked`: **545 passed**, 9 live ignored.
  - `cargo build --workspace --locked`
  - `cargo check -p classivar --release --locked`
- `git diff --check`: **passed**.

### Finding-specific probes

Temporary probes were added, run, and removed; no production code remains changed by verification. All 8 probes passed:

- **C1:** `carry_forward(rules, BP7 Moderate)` yielded `Strength::Strong` and `Change::Lowered`.
- **C2:** after `Found::NotFound`, a previously set `VariantIdentity` survived; `clinvar_variation_id()` was still `Some(17677)` and `case_file()` saved that identity with a changed variant.
- **C3:** `check_signoffs` accepted a human `verdict = "not checked"` for every item; `RuleSet::parse` accepted a `reviewed` file with no signoffs.
- **M1:** an unknown `[meta]` key was ignored; editing BP7 to `max_strength = "supporting"` still left `Strength::Strong` in `allowed_strengths()`.
- **M2:** `CaseFile::check` accepted invalid `saved_on`, an invalid gene shape, a 1000-character rule id, an empty MONDO id, invalid ClinVar evaluated/imported dates, a 10,000-character guide answer and gene-level id, and an unknown top-level JSON field.
- **M3:** setting only `variant.condition` left `has_case_data()` false; `clear_case()` left `case_gene = "BRCA1"`.
- **M4:** an invalid `9999-99-99` evaluation date took the only import slot ahead of a valid `2024-01-01`; an empty string sorts last.
- **M7:** two same-year records both appeared in `latest_candidates` and `reevaluate` selected no `latest_index`.

Static checks confirmed:

- **M5:** no `clinvar_id` exists, `watch_close` uses `unwrap_or(true)`, and `gene.rs`/`types.rs` describe four while five lookups are launched.
- **M6:** `cargo test -p classivar-sources cspec -- --list` found only the ignored live test; `gene_drawer.rs` builds `open_url` from raw `spec.id`/`spec.version`.
- **M8:** stale wording is present in `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/PRD.md`, `docs/MVP.md`, and historical audit docs; current code has `CASE_FORMAT = 2`, five gene sources, ClinVar import, CSpec, and no fictional case.

- Live external services were not rerun in this verification. Interactive GUI smoke and macOS interaction were not rerun. Human clinical sign-off, packaging/signing, and clean-machine checks remain outside automated verification.
