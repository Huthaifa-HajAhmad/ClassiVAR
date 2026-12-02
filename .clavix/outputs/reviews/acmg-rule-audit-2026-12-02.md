# ACMG/AMP rule set audit — 2026-12-02

Read-only audit of `rules/acmg-amp-points.toml` (0.14.0-draft) against its cited sources, and of how `classivar-core` enforces each rule. Started by a Codex run that stopped at its usage limit; finished by Claude. No code or rules were changed.

Source check legend: **V** = checked against the source text in this audit (quote seen); **M** = matches the auditor's knowledge of the source, not re-read (the site blocked automated reading); **—** = no source; the program's own choice.

## 1. Points and class thresholds

| Rule | File | Source and claim | Match | Engine |
|---|---|---|---|---|
| Points per strength | 1 / 2 / 4 / 8 | Tavtigian 2020: Supporting 1, Moderate 2, Strong 4, Very Strong 8 | Yes (V by the Codex run) | `RuleSet::magnitude`, signed by direction in `assess/item.rs` |
| Stand-alone | 8 | — (the file says it is its own modelling choice) | n/a | Affects totals only: `has_stand_alone_benign` forces Benign whenever BA1 counts |
| Class thresholds | P ≥10, LP ≥6, VUS ≥0, LB ≥−6, B below | Tavtigian 2020: P ≥10, LP 6–9, VUS 0–5, LB −1 to −6, B ≤−7 | Yes (V by the Codex run) | `class_for_points` (`rules/mod.rs:304`) |
| VUS tiers | no numbers | Mighton 2026 / Bennett 2025 give no ranges | Yes | `vus_tier_for` names no tier while any `min_points` is missing |

## 2. Exclusive pairs (class withheld while both are applied)

| Pair | Cited | Claim | Match | Engine |
|---|---|---|---|---|
| PP3 / BP4 | Richards 2015 | Not an explicit 2015 rule; logical (one prediction points one way) | Partly sourced | `conflicts_among` → `class()` None |
| PM2 / BA1 | Richards 2015 | Logical contradiction | Yes | same |
| PM2 / BS1 | Richards 2015 | Logical contradiction | Yes | same |
| PVS1 / PM4 | Abou Tayoun 2018 | "PM4 should not be applied for any variant in which PVS1, at any strength level, is also applied" | Yes (V) | same |
| PS3 / BS3 | Richards 2015 | Logical contradiction | Yes | same |

Enforced differently on purpose: Richards 2015 says contradictory evidence gives VUS; the app shows no class.

## 3. Combination caps

| Pair | Limit | Source claim | Match | Engine |
|---|---|---|---|---|
| PP1 + PP4 | 5 points | ClinGen 2024: "capped at +5.0 points for all locus evidence (PP1 and PP4)"; Table 4 allows PP1_Strong + PP4_Supporting | Yes (V) | `combination_overuse` → class withheld when the pair is above 5 |
| PM1 + PP3 | 4 points | Pejaver 2022: PM1 and PP3 together not above Strong | Yes (M) | same |

Enforced differently: the sources *cap* the pair's contribution (count it at the limit). The app *withholds the whole class* (see finding W1).

## 4. Strength limits (`max_strength`)

The file's own policy: `max_strength` is "the highest strength a cited, general source supports".

| Criterion | Limit | Source | Match |
|---|---|---|---|
| PVS1 | VS (with a required guide + gene-level answer) | Abou Tayoun 2018 tree | Yes (M); guide strengths match the tree |
| PS1, PS4 | Strong | Richards 2015 | Yes |
| PS2, PM6 | VS | SVI de novo v1.1 Table 2 (either code, 0.5/1/2/4 points) | Yes (M) |
| PS3 | VS | Brnich 2019, OddsPath >350 | Yes (M) |
| **PM2** | **Moderate** | **SVI PM2 2020: "decreasing the weight … from a Moderate strength level to a Supporting strength level"; no general route back to Moderate** | **No (V) — finding D1** |
| PM1, PM4, PM5 | Moderate | Richards 2015 | Yes |
| PM3 | VS | SVI PM3 v1.0 (0.5/1/2/4 points) | Yes (M) |
| PP1, PP4 | Strong | ClinGen 2024 Table 4 | Yes (V) |
| PP2 | Supporting | Richards 2015 | Yes |
| PP3 / BP4 | Strong / Moderate | Pejaver 2022 | Yes (M) |
| PP5, BP6 | listed, not counted today | Biesecker & Harrison 2018 | Yes |
| BA1 | stand-alone only; >0.05 in ≥2,000 alleles | Ghosh 2018: "Allele frequency is >0.05 in any general continental population dataset of at least 2,000 observed alleles" | Yes (V) |
| BS1–BS4 | Strong | Richards 2015; BS4 −4 points in ClinGen 2024 ("we recommend assigning −4.0 points") | Yes (V for BS4) |
| BP1, BP2, BP3, BP5 | Supporting | Richards 2015 | Yes |
| BP7 | Supporting or Strong (RNA), no Moderate | Walker 2023 | Yes (M) |

Engine: `allowed_strengths` for new assessments (`Counting::Current`), `recorded_strengths` for old records; benign never Very Strong; BA1 stand-alone only. `carry_forward` lowers copied strengths to today's limits and says so.

## 5. Combining table (`combining_table.rs`)

All 18 rows of Richards 2015 Table 5 are present and correct. Three additions:

- 1 VS + 1 Supporting = LP — SVI PM2 2020, quoted (V).
- 2 VS = Pathogenic — the program's own row, derived from the points (16 ≥ 10). Not a published combining rule.
- Any 1 Moderate benign = LB — Pejaver 2022 says this for BP4_Moderate; the program extends it to any Moderate benign criterion (its own extension).

The table never sets the shown class. It sets `both_sides_met` (which withholds) and is shown for comparison.

## 6. Findings: a class the app could show but should not

**D1 (high). A new assessment can count PM2 at Moderate.** `max_strength = "moderate"` (`rules/acmg-amp-points.toml:704`) and `PUBLISHED_CEILINGS` (`rules/tests/general.rs:26`) allow it, citing Richards 2015. The cited SVI recommendation lowered PM2 to Supporting with no general route back. Example: PVS1 + PM2_Moderate = 10 points → **Pathogenic**. Under current guidance this is 9 → Likely pathogenic, which is exactly why SVI added the VS + Supporting row. A "strength changed" note appears, but the class is shown. Copying an older record forward (`start_from_latest` → `carry_forward`) keeps PM2 Moderate, because it is within today's limit, so no "lowered" note appears (the test `a_reason_is_kept_with_its_strength_…` shows this). A gene-specific rule file is the place for a panel's PM2_Moderate.

**D2 (medium). The timeline names the points class, not the shown class.** `view/panels/timeline.rs:149-150` labels today's bar and the screen-reader summary with `today.points_class`. In a gene of uncertain significance, `class()` is VUS but `points_class` stays Likely pathogenic/Pathogenic, so the bar reads "now LP" while the rest of the window shows VUS. The timeline's own class strip uses `class()`, so the picture contradicts itself.

**D3 (medium). The "not both" pairs are only warnings, so a double-counted class is shown.** PS2 + PM6 ("either code carries the total, not both", SVI Table 2) and PP4 + PS4 ("PP4 or PS4, not both", ClinGen 2024) are in `DOUBLE_COUNTED` (`assess/pairs.rs`). That list raises a warning and still shows the class. The de novo helper offers both PS2 and PM6 buttons for one total, so applying both doubles it. Example: PS2_Strong + PM6_Strong = 8 → LP from one Strong observation. PVS1/PM4, which has the same "should not be applied together" wording in its source, withholds the class instead. Treating these pairs the same way would be a clinical rule change: it needs a source, a test and a ROADMAP note.

**D4 (low). The BA1 exception list is checked only by the helper.** `on_ba1_exception_list` (`view/panels/helpers/population.rs:77`) works only when the variant has an Allele Registry id. BA1 applied by hand to HFE p.Cys282Tyr gives Benign; the engine never checks the list. The rule file header says "no automatic matching", which is out of date because the helper does match.

## 7. Findings: a class the app withholds (or lowers) where the source would give one

All of these are deliberate and documented. They are listed because they differ from the sources.

- **W1.** Cap overrun (PP1+PP4 > 5, PM1+PP3 > 4): the sources count the pair at the cap; the app shows no class. Example: PVS1 + PM1 + PP3_Strong. The source counts PM1+PP3 as 4, giving 12 → Pathogenic. The app shows no class.
- **W2.** An exclusive pair, or both sides of the table met while the points are not VUS: Richards says VUS; the app shows no class.
- **W3.** PVS1 "whole-gene deletion": Abou Tayoun says Pathogenic; the app gives 8 points → LP. The guide text says so and points to Riggs 2020.
- **W4.** Old records are scored `AsRecorded` but still against today's exclusive pairs and caps. A pre-2024 record with PP1_Strong + PP4_Strong gets no class, so its consistency is "not checked".

## 8. Documentation mismatches in the rule file (no behaviour change)

- The `[de_novo]` comment says "This program stops PM6 at Strong". PM6 has no `max_strength`, and the PM6 note and the ceiling test say Very Strong.
- The header says `[[ba1_exceptions]]` has "no automatic matching", but the helper matches by Allele Registry id (D4).
- The ceiling test justifies PM2 Moderate by Richards 2015, which goes against the file's own `max_strength` policy (D1).

## 9. Helper tables (they only propose readings; they never count evidence)

These match the cited papers as far as checked: Brnich OddsPath limits (strict >2.1/4.3/18.7/350; <0.48/0.23/0.053) and the 11-control Moderate rule; SVI de novo points and 0.5/1/2/4 thresholds; SVI PM3 points, row limits and thresholds; ClinGen 2024 PP4 yield table (19.1% = 1 point, V); the PP1+PP4 cap applied before the bands; the Whiffin BS1 formulas (dominant ×½ follows the paper's worked example, as the file notes). Gap: a gene-specific PM2 limit is used only for recessive disease. A dominant-disease panel limit is ignored and the helper proposes no PM2. This withholds a proposal, not a class.

## 10. Review status next to every class

`status_pill` (`view/panels/picture.rs:146`) shows `UNVERIFIED rules vX`. It sits next to the class readout and in the top bar (`top.rs:23`), which is always on screen, and also in the case context, report focus and review summary panels. The timeline and verdict sentences name a class without a pill of their own, but the top-bar pill stays visible. No gap found.

## 11. Not verified here

Pejaver 2022 / Bergquist 2025 predictor limits, the PM1+PP3 wording, Walker 2023, Brnich 2019, SVI de novo and PM3 tables: PMC/PubMed blocked automated reading. They match the auditor's knowledge and the file's dated reads, but a reviewer must still check them line by line. The rules remain `UNVERIFIED`.

## Tests

`cargo test -p classivar-core --locked`: 216 + 2 + 13 passed, 0 failed. Nothing was changed, so the workspace tests and merge gate were not run.

## 12. Follow-up the same day: sources re-read with curl, findings addressed

Sources downloaded with curl: Europe PMC full text for Pejaver 2022, ClinGen 2024, Brnich 2019 and Whiffin 2017; PDFs of Bergquist 2025, SVI PM2, SVI de novo v1.1 and SVI PM3; Walker 2023 from PMC. Section 11's "not verified" items are now checked: the Pejaver and Bergquist limits for all six tools, the PM1+PP3 limit ("limit the sum of the evidence strength of PP3 and PM1 to strong"), the Brnich OddsPath and control rules, the SpliceAI limits, BP7_Strong (RNA), the de novo Table 1/2 and the PM3 tables all match.

New finding (N1, open decision): Pejaver 2022 Table 3 recommends BP4 up to **Strong**. The file stops BP4 at Moderate after misreading "moderate for benignity", which is the rule for which tools to use. This was not changed: it raises benign evidence, so the user decides.

| Finding | Outcome |
|---|---|
| D1 PM2 Moderate | Fixed: `max_strength = "supporting"`, rules 0.15.0-draft; earlier records keep Moderate; copying lowers it and says so |
| D2 timeline points class | Fixed: uses `class()` |
| D3 PS2+PM6, PP4+PS4 | Kept as warnings: 26 and 957 ERepo panel classifications use these pairs, and ClinGen 2024 allows separate PS4 cases (same decision as PS1/PM5) |
| D4 BA1 exception list | Warning beside the class when a hand-applied BA1 counts for a listed variant; withholding is an open decision |
| W1–W4 | Kept: protected invariants in AGENTS.md |
| Doc mismatches | Fixed in the rule file and sign-offs |

Tests: `scripts/check.ps1` passed (572 tests, 0 failed, 9 live-network tests ignored as usual; release build check passed). `scripts/gui-smoke.ps1` was changed (BP7 instead of PM2) but not run.

## 13. Decisions built (2026-12-02, later)

- **BP4 may reach Strong** (Pejaver 2022 Table 3). A Very Strong benign score applies Strong. ERepo benchmark unchanged.
- **BA1 on a listed variant withholds the class.** The engine now owns the match (`RuleSet::on_ba1_exception_list`) and the limit (`Assessment::on_ba1_exception_list`, `TodayLimits`). The result, the rail and the comparison with earlier reports all apply it to today's evidence only. The earlier UI-only warning was removed.
- Tests before an unrelated edit broke the build: classivar-core 223 + 2 + 13 passed; classivar 295 passed; merge gate 578 passed, 0 failed. At 21:59:25 another process rewrote `crates/classivar/src/view/panels/guided.rs`, and its `use super::*;` line now sits inside a comment (literal `\n` text and a form-feed character). Since then, neither the debug nor the release build compiles. That file is not part of this work and was left untouched.

## 14. Code review of the decisions, and fixes (2026-12-02, later)

- **The "what if" preview skipped today's limits.** It scored with plain `assess`, so with BA1 on a listed variant the result said "No class" while "Without BS2" showed Benign. Fixed: `RuleSet::assess_today(applied, limits)` is now the one way to score today's evidence; the result, the rail, the preview and `reevaluate_selected` all use it. The preview tile now says "withheld" rather than "no counted evidence" when evidence counts. Window test extended.
- **The BA1 notice hid other reasons.** With BA1 and a contradictory pair (BA1 + PM2), the screen asked only to remove BA1. It now also lists the contradictions, a both-sides result and an exceeded combined limit. Test: `hero::tests::the_ba1_notice_also_names_the_other_reasons_the_class_is_withheld`.
- **Stale BP4 = Moderate statements** in ROADMAP (strength limits, predictor item) and ARCHITECTURE corrected.
- **Predictor wording for a Very Strong score:** checked, no change. The "advises applying" sentence is used only for SpliceAI, where Walker 2023 does say that; REVEL 0.003 reads "the paper rates this Very strong for BP4. These rules stop BP4 at Strong".
- **Known limit, recorded:** the exception list is matched only by the Allele Registry id from the variant check. A variant that was never checked, or was imported from ClinVar alone, is not matched, and BA1 is not withheld for it. The identity card shows when there is no Registry id.
