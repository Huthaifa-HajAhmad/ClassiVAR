# ClassiVAR Web workbench plan and progress

## Product decision

One account-free research workbench, one case and one Rust assessment. Keep Guided as the familiar starting view. Add Suggested beside Guided and All criteria on the Criteria step. Suggested orders unresolved questions using confirmed context and available findings. It explains each suggestion and never chooses evidence or changes a strength. Guided follows the rule file. All criteria remains searchable and complete. Changing views must preserve answers, evidence, notes, position and the assessment.

Identity, field suggestions, source retrieval, report management, history, visuals and accessibility belong to all views. The next useful action can appear anywhere. Changing the criteria view must never start a network request. Keep UNVERIFIED and the exact rules version visible with each class.

## Progress

Update this table after each verified change. Record what actually ran, remaining failures and the next step. Keep the board in sync. A proposal on the board is separate from implementation status.

| Phase | Status | Verified evidence and next step |
| --- | --- | --- |
| IW-01 Audit | Audited | See timed journeys and desktop gaps below. |
| IW-02 Shared design | Verified locally | Seven states in two themes at three sizes. Keyboard and pointer resizing, collapse and narrow layouts passed. |
| IW-03 Intake | Verified locally | Tests cover ambiguous and delayed replies, explicit confirmation, dependent data, sourced choices, edits and opt-in recent values. |
| IW-04 Retrieval and ClinVar | Verified locally | BRCA1 live import and reopening passed. Tests cover provider disclosure, prefetch-on-confirm, on-demand fetch, retry, cache, record limits, duplicate submissions and truncation notices. |
| IW-05 Review | Verified locally | Switching views preserves draft notes and counted evidence. Tests cover facts, unavailable plans, custom rules and invalid worksheet input. |
| IW-06 Interpretation | Verified locally | Report separation, reconstruction, simulation, print, recovery and local file round trips passed. |
| IW-07 Release checks | Local checks passed | Browser and platform limits are listed below. Public release remains pending. |

## Baseline and unfinished work

Before this iteration, the local browser preview had five steps, nine lookup routes, Guided and All criteria, manual reports, observations, three result pictures, local case files and offline application caching. The ClinVar route flattened submissions to title and detail. Keeping a finding as an observation lost the structure needed for desktop import. The existing web cases and Rust engine must remain compatible.

Baseline checks before this iteration passed on Windows. There were 762 offline Rust tests, 36 Python checks, 11 live source tests and 29 web tests. Edge ran a review and an offline journey. Native Rust and WebAssembly matched on 28 criteria, 33 safety cases and 13,864 benchmark rows. These are historical results, not verification of new changes.

## Phase acceptance criteria

### 1. Audit

- Trace a new RYR1 review and an investigation of a published BRCA1 report. Record repeated entry, dead ends, lost context, errors, network calls and time to first usable assessment. Compare against the desktop workflows and existing roadmap.
- Inventory source clients, saved fields, clinical helpers, keyboard paths, custom rules, guided facts, earlier records, comparison, visualizations, settings and outstanding release checks. Assign each gap a phase or explain its dependency.

### 2. Shared design and prototype

- Use the existing real-case prototype and theme tokens. Keep a compact variant header, navigation, active task and live interpretation. Test collapsible and resizable panels, sticky context, optical alignment, tabular numerals, typography, spacing and consistent control heights.
- Preview loading, partial success, retry, empty, conflict, withheld and scored states. Check light and dark at 1240 × 900, 960 × 600 and mobile. Verify keyboard focus, explicit labels, hover and focus previews, reduced motion, readable contrast and no horizontal overflow.

### 3. Intelligent intake

- Recognize notation, offer searchable variant, gene and disease choices, show transcript, protein and build, and distinguish entered, retrieved, suggested and confirmed values. Never guess a build or choose among ambiguous matches. Offer inheritance and MONDO choices with their sources. Preserve explicit edits.
- Clear dependent decisions when their inputs change. Test delayed results, changing a confirmed allele, retry and reopening. Keep recent values opt-in and clearable. Restore progress without treating unanswered questions as decisions.

### 4. Retrieval and structured ClinVar

- Explain which values go to which provider. Disclose that confirming an unambiguous allele prefetches linked public gene and GRCh38 SNV sources into memory (never saved cases or offline caches); allow on-demand fetch for any uncached sources, show progress and failures per source, allow retry, reuse results in memory by provider and normalized query, show age and refresh. Distinguish a failed lookup from no matches. Keep cases, notes and lookup responses out of the offline asset cache.
- Reuse the existing ClinVar parser. Display submissions by lab, condition, inheritance, accession, evaluation date, published class, review status, criteria text, narrative, citations, source link and retrieval date. Keep missing values unknown. Offer filtering, expansion and selected import into earlier records. Handle duplicates, record limits, unclassified submissions and changed variants explicitly.
- Preserve original text, citations and provenance on save and reopen. A lab's reported codes never become counted evidence. Require an explicit curator decision for reconstruction. Keep different disease identifiers out of comparisons.
- Inventory coverage of population, consequence, prediction, gene validity, specifications and publications. Check permissions and source availability for gnomAD, REVEL, SpliceAI, CADD, MANE and PubMed. Show unsupported data honestly. Record missing keys, licences or source limitations.

### 5. Context-aware review

- Show known findings, missing information, next action and why. Rank unresolved questions deterministically, allow deferral and override, keep all criteria accessible. Verify that switching modes, importing data and reviewing facts never count evidence.
- Restore rule-file guided questions, hints, progress, guide and gene-level choices, strength limitations, source details, custom rule loading and rule mismatch handling. Reuse the Rust readers for population, predictors, functional evidence, segregation, locus and de novo and recessive evidence. Preserve replace, keep and reconsider choices.
- Do not introduce clinical logic in the interface. Any new clinical interpretation needs a source, tests and a roadmap decision.

### 6. Interpretation, history and recovery

- Compare original and reconstructed records by condition, show a timeline, publication links, overlapping evidence, conflicts and dependencies. Provide hypothetical strength changes, explain withheld outcomes and keep simulations separate from saved evidence.
- Add undo and redo, explicit local recovery with deletion controls, and a printable research summary. Verify case round trips with the desktop application. Show completeness as review progress, never as confidence in a class.

### 7. Verification and release

- Run the project checks, web tests and production build, native versus WebAssembly comparison, real browser journeys and offline reopening. Exercise Chrome, Edge, Firefox and Safari where available. Record performance, keyboard navigation, contrast, responsive layouts and screen-reader checks. List missing environments by name.
- Verify public lookups with published examples, provider disclosure, prefetch-on-confirm and error handling. Record remaining gaps, independent clinical review, curator walkthrough, hosting, privacy and provider limits before public deployment. Keep desktop available until workflows are verified.

## Later product decisions

Track reassessment alerts, optional assisted literature extraction with source verification, and authenticated laboratory workspaces separately. They require choices about storage, permissions, background processing and review. The first release stays account-free. Public hosting and retirement of desktop builds remain separate decisions.

## Verification and handoff

Use [the browser guide](../web/README.md) and [the development guide](DEVELOPING.md). Rebuild WebAssembly after Rust adapter changes. After each phase append a dated entry with the test results, remaining work and next files to inspect. Never mark a milestone complete solely because a screen renders.

- 2026-12-21 — Baseline and seven milestones recorded. Next inspect the desktop ClinVar importer, browser lookup service and lab reports panel together, and trace the real-case journeys.

### 2026-12-21 baseline audit

Headless Edge on the local production preview, one automated run per path, measured from first entry. These are interaction times with a warm local service, not estimates of curator effort.

- RYR1 CA024770 to a visible Result after explicitly applying PP3 took 0.54 s with zero API calls. The first timing attempt waited for a hidden narrow-screen badge. The repeat checked the visible Result. Registry retry, identity selection and conflicting evidence have separate browser tests.
- BRCA1 c.5266dup to a controlled flat response took 0.36 s with one ClinVar request. Without a registry match the curator retyped 17677. Keeping a finding lost the structured report fields. There was no route to a reconstructed assessment without manual entry. The desktop fixture covers import, duplicate handling, limits and reopening.
- Shared desktop gaps by phase: 2 covers keyboard focus, layout and saved theme/picture controls. 3 covers identity edits, gene validity and disease choices. 4 covers registry, ClinVar, ClinGen, G2P, both PanelApps, CSpec, gnomAD, ProtVar and VEP. 5 covers rule loading, guided facts and clinical worksheets. 6 covers comparison, prior evidence, simulations and recovery. Keep the desktop combining table, timeline and detailed worksheets available until browser parity is demonstrated. Phase 7 tracks browser and release checks.

### Source coverage and limits (checked 2026-12-26)

The local lookup service returned 103 structured submissions for the public BRCA1 example (17677), with Cache-Control no-store. The desktop fixture is a dated snapshot and has a different count. All 11 live Rust source tests passed. No patient information was sent.

| Source | Available now | Public hosting dependency |
| --- | --- | --- |
| Allele Registry and [MANE](https://trace.ncbi.nlm.nih.gov/refseq/MANE/) | Registry transcript and protein when returned | No local MANE download or independent transcript selection. |
| ClinGen, G2P, PanelApp and CSpec | Gene validity, panels and specifications | Check provider rate limits before sharing a server. |
| [gnomAD](https://gnomad.broadinstitute.org/) v4.1 | Frequencies and counts for each group, REVEL, SpliceAI and Pangolin | GRCh38: single-base changes, and insertions, deletions and duplications of at most 49 bases. Review the terms of each score. |
| [ProtVar](https://www.ebi.ac.uk/ProtVar/) | AlphaMissense, CADD, popEVE, EVE and ESM-1v | Single-base changes on GRCh38 only. Review the terms of each score. |
| Ensembl VEP | REVEL, SpliceAI and PubMed links | The same changes as gnomAD. Its sequence service also gives the genome bases that place an insertion or deletion. Review upstream terms before redistribution. |
| [CADD](https://cadd.bihealth.org/download) | When returned through ProtVar | Commercial use requires a licence. Confirm the proposed use before deployment. |
| [REVEL](https://sites.google.com/site/revelgenomics/downloads) and [SpliceAI models](https://github.com/Illumina/SpliceAI/blob/master/spliceai/models/LICENSE) | The models and full score files are not downloaded; single scores come from gnomAD and Ensembl VEP | Non-commercial restrictions apply. No approval for redistribution assumed. |
| ClinVar and [PubMed](https://ncbiinsights.ncbi.nlm.nih.gov/2017/11/02/new-api-keys-for-the-e-utilities/) | Submission citations and links, VEP references | No abstract ingestion. Budget NCBI requests across visitors and arrange a key before exceeding the unkeyed limit. |

### 2026-12-21 recovery and interpretation

The Edge production journey passed with a real RYR1 case. Changing review modes made zero API calls. Only one of two reports shared the condition. Trying removal of PS4 produced a separate eight-point result, while the download retained all five original entries. Print styling excluded the simulation. Explicit recovery, deletion and both themes at three widths passed. The first gate run stopped on Rust formatting. Recheck after integration.

### 2026-12-21 integration

- Live Edge imported one BRCA1 report with narrative, codes and publications. The duplicate could not be selected. Reopening retained the original text. Explicit reconstruction changed only the earlier record.
- The Windows gate passed 772 offline Rust tests, 36 Python tests, builds, formatting, lint and quality checks after formatting the new adapter, moving the preview executable out of the build path and splitting two large functions. Explicit TypeScript extensions fixed the Node verifier. Native and WebAssembly builds agreed on 28 criteria, 33 safety cases and 13,864 ERepo rows.
- Edge, Playwright Chromium, Firefox and WebKit passed the recovery and timeline journey. A new Edge test caught stale undo history after loading the same rule version. It passed after resetting history on rule activation. Keep the desktop application available for independent review, full desktop-specific report tools and the combining table.

### 2026-12-21 final local verification

The production build and 99 web tests in 18 files passed. The integrated Windows checks passed with 772 offline Rust tests and 36 Python tests. All 11 separately requested live source tests passed. The latest Rust build matched native scoring on every parity input. The web build uses the same Rust case reader and writer as desktop. The earlier desktop tests also passed. A physical file exchange through the desktop window has not been tested.

The browser checks covered the RYR1 review, withholding, the BRCA1 live import, duplicate protection, reconstruction, recovery, offline reopening, keyboard controls, rule switching, print media and theme changes. The first accessibility scan caught transient contrast loss on Open and Save. Removing the background transition resolved it. Automated checks do not establish screen-reader usability. The local production build took about 1.2 seconds in Vite after type checking. The earlier journey timings are single-run observations.

The recovery copy is manual and includes case details. It names the rules the case was last saved with, so a restored case still says when the rules in use are different. It survives closing the tab and is accessible to other users of the same browser profile until deleted. An import preserves text and citations within the desktop format limits. Overlong fields are shortened and the summary warns the curator. The original submission remains available through its link. Loading a rule file resets edit history even when its version matches. Reopening a case after a reload uses built-in rules unless the custom file is loaded again.

**Still to verify before deployment**

- Branded Chrome was unavailable. Chromium passed. Safari needs macOS. Playwright WebKit passed. Test the actual browsers on the release machines.
- A screen reader and a curator walkthrough require an interactive session. No desktop mouse or keyboard smoke test ran because the machine was not declared free.
- A qualified reviewer must independently verify the clinical content. Keep UNVERIFIED visible. No scoring rules changed. Confirm hosting, provider permissions, request budgets and privacy terms before any deployment.
- Keep desktop available for its dedicated combining table, historical guide reconstruction and desktop-specific explanations. The web timeline accepts explicit reconstruction. It does not infer missing historical guide answers.

### 2026-12-21 code-review remediation (19 findings)

All 19 verified findings from the DeepSeek v4.1 Flash 1214 full code review (2 High, 7 Medium, 10 Low) were resolved with regression tests and zero clinical rule changes:

- **Case compatibility and provenance**: Added `open_case_json` carry-forward in `crates/classivar-wasm/src/carry.rs` so saved cases with strengths above current caps open on Web with adjustment notices. Included ClinGen `disease_id` (MONDO) in `crates/classivar-api/src/genes.rs` and `web/src/lib/intake.ts`. Bounded Allele Registry identity fields against `MAX_IDENTITY_CHARS`. Extended ClinVar truncation warnings on both Web (`clinvarImport.ts`) and desktop (`clinvar_records.rs`).
- **Clinical safeguards and state**: Preserved `gene_decision` on variant text edits when the gene is unchanged; required confirmation and removed `BA1` before clearing a checked identity. Aligned `isValidGeneSymbol` with Rust (`1..=20`, `[A-Za-z0-9-]`) and recorded recent genes only on blur/commit/lookup. Aligned `StepBar` progress counts with Rust (excluding discouraged `PP5`/`BP6`). Lifted `CriteriaStep` UI state and editor drafts into `WorkspaceBody` (`useCriteriaWorkspaceState.ts`) and passed clamped `safeIndex` to `tryReviewPlan`.
- **Visuals, safety, and UX**: Exposed `classMinPoints` in WASM DTOs and unified `ResultVisuals` on `buildWidenedScale`. Propagated commit errors, bounded lab/observation fields to core limits, and guarded against uncaught exceptions at record/observation caps. Added `helper = "locus"` routing, consent-revocation abort for background lookups (superseded on 2026-12-22 when the consent checkbox was replaced by public-source status), `tryReportHistory` + `WorkspaceErrorBoundary`, WASM custom-rule rollback on UI rejection, `ConfirmDialog` Tab focus trap + focus restoration, clean print summary separator (`·`), and a 64-entry LRU bound on the in-memory lookup cache.

Verification passed: `scripts/check.ps1` (776 offline Rust tests, 36 Python tests, formatting, clippy `-D warnings`, release clippy and quality limits), WASM rebuild + native parity (28 criteria, 33 safety cases, 13,864 ERepo rows), 113 Vitest tests across 20 files, `npm --prefix web run build`, all four Edge Playwright journeys (`browser_test.py`, `offline_test.py`, `workbench_test.py`, `clinvar_live_test.py`), `axe-core` WCAG 2A/2AA/2.1AA scan (`[]` violations), and whitespace/encoding checks.

### 2026-12-21 pass-2 remediation (styles, prototypes, CI, notices & E2E)

All 15 verified findings from the uncovered-surface DeepSeek review (1 High, 6 Medium, 8 Low) were resolved:

- **CSS, print, contrast & focus**: Updated `web/src/styles/research.css` to hide `.interpretation-pane`, resize/dock controls, and form controls in print while keeping `.result-strip` (with `UNVERIFIED`) visible and restoring vertical spacing. Increased `.interp-handle` target width to 24px and switched resting handle/secondary/pill/step-num borders to `--input-border` (`>= 3:1` in both themes). Removed placeholder opacity reduction (`controls.css`), added `:focus-visible` outlines for checkboxes, `<summary>`, and links, and enabled wrapping on long `.t-figure`/`.t-code` tokens and mobile `.btn` labels.
- **Prototypes**: Synced `docs/design/prototype/tokens.css` and `starter.html` fallback tokens with `look.rs` and web tokens (`--panel-radius: 14px`, `--chip-radius: 6px`, `--control-radius: 8px`, `--line-strong`, dark `--segment-raised: #33373e`, broader `:focus-visible`), updated `starter.html` rule status to `UNVERIFIED rules v0.15.1-draft`, and corrected RYR1 dbSNP ID to `rs118192124`.
- **Gate, CI, release & notices**: Added `--locked` and `Cargo.lock` `wasm-bindgen` resolution to `build-wasm.ps1`, `build-wasm.sh`, and `verify-wasm.mjs`. Extended `scripts/check.ps1`, `scripts/check.sh`, `.github/workflows/ci.yml` (`web` job), and `.github/workflows/release.yml` to build/verify WASM and `web/`. Split macOS signed-and-notarized vs signed-only steps in `release.yml` so empty notary secrets are never passed. Added `wasm32-unknown-unknown` to `about.toml`, appended web runtime packages in `scripts/third-party-notices.ps1`, and regenerated `THIRD-PARTY-NOTICES.md` and `THIRD-PARTY-LICENSES.html`. Changed `./scripts/check.sh` to `sh scripts/check.sh` in `docs/DEVELOPING.md`.
- **E2E hardening**: Exported `EXPECTED_RULE_STATUS` from `rules/acmg-amp-points.toml` in `ryr1.py`, made Playwright browser channel configurable via `CLASSIVAR_E2E_CHANNEL`, checked `.page-frame` clipped overflow, monitored console/page errors and pre-load/offline network requests, and added a Step 4 print assertion in `workbench_test.py`.

Expanded `scripts/check.ps1` passed end-to-end (776 Rust tests, 36 Python tests, locked WASM build + parity on 13,864 ERepo rows, 113 Vitest tests, production build). All four hardened Edge Playwright journeys and `axe-core` WCAG 2A/2AA/2.1AA scan (`[]` violations) passed. Note: `web/index.html` lacks a favicon (`/favicon.ico` 404 is filtered in the E2E console monitor), and `THIRD-PARTY-LICENSES.html` contains trailing whitespace from upstream Apache-2.0 text.

### 2026-12-22 UI polish, de-redundancy & context-aware prefetch remediation

Addressed user-reported redundancies, missing icons, misalignments, empty cards, and missing prefetched data on live `Chr12(GRCh38):g.111263815T>C` (`CUX2` / `CA243579040`) and `RYR1` workflows without changing any clinical rules or saved case formats:

- **Context-aware prefetch & auto-confirm**: Added `web/src/lib/prefetch.ts` and `useCachedStepContext` (`useCriteriaWorkspaceState.ts`). When an Allele Registry lookup returns one unambiguous allele with no prior variant evidence conflict, `VariantStep` auto-confirms it, fills `gene`, and prefetches eligible gene endpoints (`clingen`, `g2p`, `panelapp-uk`, `panelapp-au`, `cspec`), GRCh38 SNV endpoints (`myvariant`, `vep`), and linked `clinvar` into the in-memory cache only (never `localStorage` or offline caches). Ambiguous multi-allelic matches and conflicting cases still wait for explicit choice / `ConfirmDialog`; opening saved files and switching views never trigger network calls. `ConditionStep` aggregates all cached gene endpoints immediately with per-tab record counts, and `CriteriaStep` displays read-only `Retrieved reference (not auto-counted)` findings (`RetrievedContextStrip.tsx`) on matching Guided categories and `Suggested`.
- **Icons, shell & alignment**: Added stroke-2 SVG icons (`web/src/components/Icons.tsx`) and theme transition suppression (`fileIo.ts`). Moved `CaseTools` into `TopBar` with proper button styling, icons, and tooltip help; rendered recovery restore as a Start-screen banner when no case is open. Removed the duplicate `TopBar`/`WorkspaceContextBar` `UNVERIFIED` pills when another visible pill is already on screen (keeping `UNVERIFIED rules v0.15.1-draft` visible with every class), removed the `interp-width-label` pixel readout, added a `Readiness` checklist to `ResultPanel`, fixed `.seg` fit-content grid alignment, aligned `Coordinate or ID`, highlighted embedded genome builds without guessing bare coordinates, and added compact `.identity-grid` / `.field-grid-2` layouts.
- **De-redundancy & rich data**: Combined `PrivacyNotice` and outbound query disclosure into one inline line, replaced side-by-side `Check`/`Refresh` buttons with one action button, removed the `"Optional offline check"` filler box, the redundant gene-service disclaimer, duplicate candidate lists, self-suggesting gene chips, and `Unanswered` section badges. Rendered full `IdentityDetailsGrid` with external links (ClinGen, ClinVar, dbSNP), semantic PanelApp/validity rating badges, and an explicit notice when a checked allele has no linked ClinVar variation ID. Wrapped `Print research summary` to content width.

### 2026-12-22 Step 2/3 workflow polish, ProtVar + gnomAD v4.1 & mid-aligned hero

- **Rust live sources (`classivar-sources` & `classivar-api`)**: Added `post_json` (`lib.rs`), `EMBL-EBI ProtVar` (`protvar.rs`: canonical AlphaMissense, CADD PHRED, popEVE/EVE/ESM-1v), and `gnomAD v4.1` GraphQL (`gnomad.rs`: exome/genome AC/AN/AF/homozygotes/FAF95 popmax, REVEL/SpliceAI/Pangolin, explicit absence only on `Variant not found`). Wired `/api/v1/protvar` and `/api/v1/gnomad` while keeping `/api/v1/myvariant` compatible. *All of Us* (no stable public REST lookup API) and `query.dbnsfp.org` (license prohibits automated scraping) are linked externally instead.
- **Step 2 (`Condition & gene`)**: Merged gene symbol, gene-disease decision, condition name, MONDO ID, and inheritance into one top decision section. Replaced stacked curations + database cards with one unified tabbed **Gene–disease evidence** explorer (`Curations (N)` plus each source tab; default `Curations` when suggestions exist). Grouped duplicate inheritance choices by mode with combined sources, marked matching curations `Active`, and removed `aria-pressed` from `role="tab"` buttons (`.seg button[aria-selected="true"]`) to satisfy WCAG ARIA rules.
- **Step 3 (`Evidence`) & Live interpretation**: Replaced the consent checkbox wall in `BackgroundRetrievalPanel.tsx` with a compact 1-card **Public source status** bar (still zero automatic requests on mount/file open). Switched web prefetch and lookup cards from stale `MyVariant.info / ALFA` to `gnomAD v4.1` + `EMBL-EBI ProtVar` + `Ensembl VEP`, with external links to `gnomAD v4.1`, `ProtVar`, `All of Us Data Browser`, and `dbNSFP`. Added distinct dashed `.empty-state` cards for `Observations (0)` and `Lab reports (0)` (keeping manual forms collapsed behind toggle buttons). Mid-aligned the Dial/Column/Track visual, status heading/badge, caption, and `UNVERIFIED` pill inside `.result-panel-hero`.
- **Onboarding mode flow (`StartScreen`)**: Stated and enabled selecting `Suggested`, `Guided`, or `All criteria` directly on `StartScreen` (explicitly noting all modes share one case, prefetched public sources, ClinVar import, and live scoring), updated the 5-step journey hints, persisted the UI preference as `classivar-criteria-view` (default `guided`), and lifted `criteriaView` into `App.tsx` so Step 4 honors the choice for new/opened cases and preserves it across `Undo`/`Redo`.

### 2026-12-22 Claude Sonnet 5.5 High diff-review remediation

Remediated the review findings across Rust sources, API tests, web libraries, components, and docs without changing clinical rules:

- **Stale Allele Registry race & abort safety**: `LookupCard.tsx` now manages an `AbortController` per lookup (aborting on unmount/re-query) and guards state/`onSuccess` updates against unmounted or aborted runs; `VariantStep.tsx` reads `latestCaseRef.current` instead of render-time `caseFile` and discloses prefetch-on-confirm.
- **Rust source hardening**: `protvar.rs` rejects empty `inputs`/`derivedGenomicVariants` (while keeping mapped intergenic hits valid), bounds upstream messages, validates finite/range-checked CADD, AlphaMissense (`0..=1`), and popEVE/EVE/ESM-1v scores, and labels non-canonical isoform fallbacks. `gnomad.rs` requests and displays `filters`, reports explicit `AN = 0` and listed-without-counts coverage notices, removes the hardcoded headcount, rejects missing-error null replies and impossible allele frequencies, and bounds GraphQL error text. `classivar-api/src/tests.rs` adds lowercase, mitochondrial, and GRCh37 rejections for `protvar` and `gnomad`.
- **Browser validation, prefetch failures, provenance & ARIA**: Unified `isSingleSubstitutionGrch38` in `caseHelpers.ts` (case-sensitive uppercase nuclear GRCh38 SNV, no self-substitution) and applied it to `gnomad`, `protvar`, `myvariant`, `vep`, and `variantCoordSlug`. Normalized gene cache keys in `api.ts`, recorded bounded in-memory lookup failures surfaced in `BackgroundRetrievalPanel`, `ResultPanel`, and `WorkspaceContextBar`, bucketed Step 4 findings deterministically by `(endpoint, title)`, and allowed fetching uncached sources even when others are cached with stable chip keys and retry abort on unmount. Added HGVS mismatch warnings and `[Query ...]` observation prefixes in `EvidenceStep.tsx`, labeled *All of Us Data Browser* best-effort, implemented full roving-`tabIndex`/Arrow/Home/End/`tabpanel` ARIA on `GeneLinkSection.tsx`, made `StartScreen` read live `criteriaList.length`, added a `setTimeout` fallback to remove the theme-transition style in hidden tabs, and updated stale consent wording in `docs/WEB-WORKBENCH.md`.

### 2026-12-22 UX polish: distinct colored scores, VEP REVEL/SpliceAI, single privacy notice & dedup

- **Distinct predictor scores & colored badges**: Split `protvar.rs` `popEVE`, `EVE`, and `ESM-1v` into separate findings (`5` total with `CADD` and `AlphaMissense`). Added `web/src/lib/scoreBadge.ts` using WCAG-verified `panel-red`/`panel-amber`/`panel-green` tokens to color calibrated `REVEL`, `AlphaMissense`, and `SpliceAI` scores (`PP3`/`BP4` bands via `readPredictor` with rule-table fallback), reference predictors (`CADD`, `popEVE`, `EVE`, `ESM-1v`, `Pangolin` without inventing ACMG codes), `gnomAD v4.1` statuses, and gene ratings inside both `LookupCard` and `RetrievedContextStrip`.
- **VEP modernized on web (`REVEL`, `SpliceAI`, `PubMed`)**: Enabled `REVEL=1&SpliceAI=1` in `vep.rs` / `vep/read.rs` (unit-range validated; legacy `SIFT`/`PolyPhen-2` kept in Rust for desktop tests), and filtered Web `/api/v1/vep` (`classivar-api/src/main.rs`) and `prefetch.ts` to keep only `REVEL`, `SpliceAI`, and `PubMed` (deduplicating `REVEL`/`SpliceAI` already returned by `gnomAD v4.1`). Upgraded the `dbNSFP` link to `https://query.dbnsfp.org/variant/{chr-pos-ref-alt}` and aligned `sourceCoverage.ts` with `query.dbnsfp.org`'s verbatim notice (public interactive research allowed; bulk crawling prohibited; commercial/platform integration governed by `dbnsfp.org/license`).
- **De-duplication & single onboarding privacy notice**: Removed the redundant `"Entered"`/`"Confirmed"` chip from `VariantNotationSummary.tsx`; moved the single `PrivacyNotice` to `StartScreen.tsx` and removed duplicate per-card privacy/prefetch blurbs from `LookupCard.tsx`, `ClinVarSubmissionPanel.tsx`, `VariantStep.tsx`, and `BackgroundRetrievalPanel.tsx`. Added `formatLookupObservationFinding` and `isObservationAlreadyKept` in `caseHelpers.ts` (blocking duplicate observations and disabling kept buttons as `Kept`), and collapsed duplicate `source` + `title` labels in `RetrievedContextStrip.tsx`.
