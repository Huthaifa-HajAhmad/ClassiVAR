# MVP

## Browser release

The first browser release is a public research workbench that needs no account. A curator can review a variant, choose evidence and exchange case files with the desktop app. The browser runs the Rust engine locally. Only an explicit lookup sends an identifier to the lookup service. Shared laboratory workspaces, accounts and server storage of cases are a later phase.

The browser app is the main product since 2026-12-25. The list below describes the desktop app; the browser gaps are in step 2 of the [roadmap](ROADMAP.md).

The workbench lets a curator investigate a reported classification or start with a genomic coordinate. The curator records observations, judges the evidence and explains an independent interpretation.

The opening screen offers both workflows, direct criterion entry, an explanation of classification and opening a saved case. Guided review shows the rule before the curator applies it. (A fictional demo case was offered until 2026-11-22; it was removed when the app became an explanation tool.)

A checked GRCh38 single-base change, or an insertion, deletion or duplication of at most 49 bases, can be looked up at the curator's request in gnomAD and Ensembl VEP, from both apps. ProtVar covers single-base changes only. The curator can keep findings with their sources, compare citations across reports and inspect how one unresolved question might affect an existing class.

## In scope

New and reported assessments, guided review, case files, ClinVar import and discovery of released ClinGen specifications are implemented. Human rule review and clean-machine installer checks remain open.

1. **New-variant path:** apply criteria, change strengths, see points, class, lanes, warnings, and what would change it.
2. **Reported variants** support inspection of submissions, reconstruction and comparison with other reports or the curator's decisions. Missing information remains unknown.
3. **Gene checks:** ClinGen validity, Gene2Phenotype, both PanelApp services, released ClinGen CSpec specifications, and explicit `--rules` files for a compatible gene-specific rule set, with manual override and source/date provenance. OMIM and DECIPHER are not connected.
4. **ClinVar record import** for the reported-variant path.
5. ~~Learning layer and lesson set~~ dropped 2026-11-22: each criterion's rule text opens on demand instead.
6. ~~Practice shelf~~ dropped 2026-11-22.
7. **Windows and macOS builds.**
8. **Guided assessment (added 2026-11-27):** the same evidence reviewed one question at a time along the rule file's ten-step path, with "does not apply" and "deferred" saved in the case and review progress shown. It shows progress only; it does not claim the class is settled.

## Not covered: other frameworks

ClassiVAR scores germline sequence variants with the ACMG/AMP 2015 criteria and their ClinGen refinements. It is not built for copy-number variants (Riggs 2020, ACMG/ClinGen CNV points), mitochondrial DNA variants (McCormick 2020), somatic or cancer variants (AMP/ASCO/CAP 2017; ClinGen/CGC/VICC 2022 oncogenicity), or low-penetrance and risk alleles. The welcome screen says so; the PVS1 "whole-gene deletion" answer points to the CNV framework.

## Out of scope for the MVP

Gene-specific rule overlays, the saved re-check list, slide and PDF export, shared cases, VUS tier numbers, accounts.

## Lesson set for the MVP (dropped 2026-11-22, kept as history)

0. The framework and its vocabulary
1. Evidence types and where to find them
2. Strength and points
3. Combining evidence (points and the 2015 table)
4. ClinGen refinements (PM2, PVS1 tree, predictor thresholds, functional evidence)
5. Re-evaluating a reported variant
6. VUS sub-tiers and reporting (Bennett 2025, Mighton 2026)

## Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Spike: GPUI Kit runs and draws on Windows | **Done 2026-11-03.** Builds, opens, draws the points scale; clicks work. macOS not yet tried. |
| M1 | Rules engine with tests and the built-in rule file | **Done 2026-11-03, hardened 2026-11-04** after the audit and the Phase C safety pass. 73 engine tests at the time (133 at 2026-11-08), 28 criteria, 2015 table rows, the ClinGen 2020 addition and the PVS1 guide covered. Content still UNVERIFIED. |
| M2 | New-variant screen | **Done 2026-11-03; redesigned and audit-fixed 2026-11-04** (variant name, class withheld when criteria contradict, no class without evidence, contrast, confirm steps, saving and opening a case, light/dark switch, PVS1 situation guide). Needs: automated UI tests and a keyboard pass. |
| M3 | Reported-variant view | **Done 2026-11-03; phase B 2026-11-04.** Engine (`reevaluate`), records, history table, reasons and verdict work in the real app; tests use a published real case, not a fictional example. Each VUS record can name its sub-tier with definition and source. Remove asks first, record labels are unique, lab names can be entered or suggested, and ClinVar fills are implemented (M5). |
| M4 | Gene checks | ClinGen validity, Gene2Phenotype, both PanelApp services and released ClinGen specifications are available. The specification links include the condition and version. OMIM access and offline caching remain open. |
| M5 | ClinVar import | Implemented. Reports preserve the source and evaluation date. The curator can select any eligible report to compare and copy. |
| M6 | ~~Lessons and practice shelf~~ | Dropped 2026-11-22 |
| M7 | Content review | A qualified reviewer has checked every rule entry and supplied human sign-offs; `UNVERIFIED` is shown unless the complete `reviewed` requirements pass |
| M8 | Packaging | Installer for Windows and a macOS app that a colleague can run unaided. **Built 2026-11-22** (v1.0.0, `docs/RELEASE.md`); signing and a colleague's unaided run are open. |

## Acceptance for the MVP

- Every number and rule on screen traces to a source in the rule file.
- The app never classifies without the curator choosing criteria.
- All automated tests pass; the app was launched and used on both platforms.
- The rule set is marked "reviewed" by someone other than the author, or the app still says UNVERIFIED everywhere it shows a class.
