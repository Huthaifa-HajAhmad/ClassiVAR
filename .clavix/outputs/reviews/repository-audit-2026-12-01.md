# ClassiVAR implementation audit

1 December 2026. Audited the working checkout at commit `4858cec` on Windows, including the local changelog edit. The scope was the current research workbench, its two assessment workflows, its safeguards and the evidence for release readiness.

## Product coverage

| Intended outcome | Implementation and evidence |
|---|---|
| Explain a curator's choices | Implemented. The engine scores selected evidence, shows the points and combining-table results, and withholds a class for empty evidence and specified conflicts. The desktop app exposes the breakdown, source text and what would change the result. |
| Guide a review | Implemented. Free and guided review use the same counted evidence. Decisions and optional context answers survive saving and reopening. The ten-step path and its window and keyboard tests ran. Human review of the content remains open. |
| Compare earlier reports | Implemented with two important gaps below. The app imports ClinVar submissions, keeps lab-stated criteria as text, records conditions and rescales evidence under today's rules. |
| Check the variant and gene | Allele identification, ClinGen validity, Gene2Phenotype and both PanelApp services are connected. The MVP also calls for finding applicable gene-specific specifications. That lookup remains open. Applying gene-specific rules is a separate, later requirement. |
| Keep a local case | Save/open, file validation and change tracking exist. Native dialogs and a clean installation were outside this Windows automated run. |
| Share with colleagues | Windows and macOS packaging are defined. The roadmap leaves signing, clean-machine installation by a person and qualified rule review open. The owner’s one-month learning outcome requires observation with users. |

Lessons and a practice shelf were explicitly dropped. Export, shared cases, automatic population or predictor lookup, and class stability are outside the current release scope.

## Findings and acceptance checks

1. **High — copying evidence can cross conditions.** In `crates/classivar/src/view/evidence.rs:156`, “Start from the latest record's evidence” selects the greatest year and entry position across all records. The comparison code in `crates/classivar-core/src/reevaluate.rs:161` first excludes known different conditions. The copy action clears today's evidence and counts the chosen report's criteria. Use the same eligibility rule for both actions and identify the source report in the copy control. For a regression check, open the published RYR1 fixture with malignant hyperthermia as today's condition. Both actions should select the 2023 report even though the myopathy report is from 2026. With only a known different-condition report, copying should be unavailable and preserve today's work.

2. **High — an external rule file can display “reviewed” without entry-level sign-offs.** The production loader in `crates/classivar/src/rule_file.rs:22` calls the parser. Its review metadata check accepts a name and calendar date, as the passing test in `crates/classivar-core/src/rules/tests/general.rs:195` demonstrates. The separate entry-by-entry check in `crates/classivar-core/src/rules/review.rs:121` runs in tests and the packet generator. The bundled file currently says unverified. Enforce the same evidence requirement when opening external rules, or refuse their reviewed status until a matching sign-off file can be checked. Exercise startup and the Rules button with a reviewed header and missing sign-offs.

3. **High — ClinVar import can choose the older report as the latest.** Import sorts submissions newest first, then sorts the retained records by year alone in `crates/classivar/src/view/clinvar_records.rs:40`. Within a year, the older report remains last. Comparison treats the last entry as latest for a tied year. An undated submission also receives the import year at line 59, so it can outrank a genuinely dated report. Preserve the evaluation date through selection and distinguish an unknown date from the import date. Verify two evaluations in January and December of the same year, an undated submission, and a second import into an existing case. The December evaluation should remain the newest known one regardless of import order.

4. **Medium — changing the condition can keep a gene answer from the previous disease.** In `crates/classivar/src/view/variant.rs:152`, an unmapped ClinGen rating leaves the old gene answer in place, yet the banner attributes that answer to the new rating. The general source picker at line 180 also changes today's condition while retaining the existing answer. This matters because the engine uses that answer to limit today's class. When the disease changes, clear the prior disease's answer or ask the curator to confirm it for the new disease. Verify both a prior “Yes” and a prior “Doubtful,” plus reselecting the same condition.

5. **Medium — the written privacy promise conflicts with the product.** `docs/PRD.md:76` says lookups never send a variant. The Check action submits a variant query to the ClinGen Allele Registry in `crates/classivar-sources/src/allele_registry.rs:28`. Import sends a variation ID to NCBI in `crates/classivar-sources/src/clinvar.rs:47`. Document which user action sends which value and to whom. Update the current MVP status alongside this change. Its historical summary still describes ClinVar import as unbuilt.

The implementation findings above come from tracing the normal application paths and reading the tests. The proposed regression checks are acceptance criteria for fixes.

## Verification

The Windows merge checks completed successfully, including formatting, Clippy, the debug build, release-mode checking and 542 offline tests. The count comprises 277 app tests, 207 core unit tests, two benchmark tests, 13 guided integration tests and 43 offline source tests. The eight live tests skipped by that command all passed in a separate invocation. The review packet and benchmark generators were run against the audited rules.

The benchmark used 13,864 panel classifications. Points matched on 12,578 rows and the combining table matched on a further 764. Together that is 13,342 of 13,578 rows with evidence (98.3%). The benchmark uses evidence already selected by expert panels. It measures reproduction of their classifications under that input. The sign-off file contains 84 AI sign-offs and zero human sign-offs.

The interactive Windows smoke test takes over the active mouse and keyboard and was not repeated. macOS interaction, installer signing and clean-machine installation were not verified in this audit.

## Upgrade order

1. Fix report selection, external review status and disease-specific gene answers. Test through the buttons and file loader, with the same inputs used for the engine assertions.
2. Align the privacy and feature documentation with current behavior. Add a compact list of shipped, open and retired requirements at the top of the MVP document so historical notes can remain intact.
3. Add read-only discovery of applicable ClinGen expert-panel specifications. Show the gene, condition, specification version and source link and preserve curator control of the evidence.
4. For wider use, complete the human review packet and have a colleague install each distributed package and complete the published RYR1 workflow unaided, including Save and Open. Record the build version and outcome for each platform.
