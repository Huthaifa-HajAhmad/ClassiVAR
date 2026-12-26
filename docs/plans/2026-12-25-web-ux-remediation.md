# Web UI/UX remediation plan

Date: 2026-12-25. Scope: the browser app (`web/`). No clinical rule, point value or class limit changes.

## Goal

A new user can take one variant from the start screen to the result without retyping a value the app
already shows, without losing their place, and without meeting an unexplained term. Every screen uses one
spacing scale and one set of control sizes.

## Rules every package keeps

- `UNVERIFIED rules vX` stays next to every class that ClassiVAR computes.
- Nothing is applied for the curator. "Use this value" fills a box; the curator still presses Apply.
- A failed lookup is always visible, also when its section is closed.
- gnomAD's overall allele frequency is never offered as the highest continental frequency.
- Limits and points come from the engine, never from `web/src`.

## Packages

| Package | What changes | Finished when |
|---|---|---|
| 1. Spacing and alignment | Distances only from the 4 px scale, control heights 36 / 32 / 24, shared layout classes instead of inline styles, browser paragraph margins removed | `web/src/lib/spacingGrid.test.ts` passes and guards both rules |
| 2. Shell and start screen | Each step opens at its top with the focus on its title; the "Saved" notice ends at the next edit; one summary below 1100 px; one-row phone header; plain start screen; browser storage controls grouped and explained; clear service-down message | Tests cover focus, notice and message |
| 3. Variant and condition | Unchanged (`=`) alleles set apart; names on the confirm buttons; one error per problem; one main action per curation; inheritance in full words; the gene link question comes after the condition | A doubtful or open gene link is easy to see |
| 4. Evidence | Own reports before the ClinVar list; ClinVar opens in short pages; no score shown twice; score direction explained; protein and splicing readings named; no box inside a box inside a box | The page with 46 submissions is about a quarter of its old height |
| 5. Criteria and helpers | Values found by the sources offered in the helper; helper scores no longer called "points"; helper fields aligned; the missing frequency values explained; one status per criterion; CSPEC notice | The curator types no score the app already has |
| 6. Result | Class is the largest text; the scale and its limits shown; breakdown names each criterion, strength and reason; neutral comparison heading; "What if" and timeline aligned; reason for a doubtful-gene VUS shown | A reader can explain the class from the first screen |

Package 1 comes first because the others build on it. Packages 2 to 6 own separate files and can run side by side.

## Checks

`npm test`, `lint`, `unused`, `typecheck`, `size`, the browser tests (`web/tests/e2e/run.py`), and screenshots of
every step in light and dark at 1240, 960 and 390 px wide.

## Left out, with the reason

- The help text of PM2 in `rules/acmg-amp-points.toml` names desktop controls. The file is signed off by its
  fingerprint, so the text waits for the next rule version.
