# Changelog

## Unreleased

- The browser app is easier to follow for a first-time user. Every step opens at its top. All pages share one spacing scale and one set of control sizes, so cards, fields and buttons line up.
- The start screen asks only for a variant or a saved file. How the criteria are shown is chosen in the Criteria step.
- Condition & gene: "Use condition" fills the name, the MONDO id and the inheritance together. Inheritance is written in full words. The question whether the gene causes the condition stands on its own, so an open answer is easy to see.
- Evidence: the reports in your case come before the ClinVar list, which opens a few rows at a time. A score that gnomAD and Ensembl VEP both send is shown once.
- The scores in the PM3, segregation and de novo helpers are no longer called points, because they are not the points of the class.
- Result: the class, the limits of the five classes, and the name, strength, points and reason of every criterion are at the top of the page.
- When ClinGen has its own rules for the gene, the browser says that ClassiVAR does not apply them by itself.
- A note about a strength you set by hand now says "PP3 is applied at Moderate. Its usual strength in these rules is Supporting." in both apps. The old text, "strength changed", could be read as a change made by the program.
- When the lookup service does not run, the browser says so, instead of showing a technical message.
- The message about a failed refresh stays until that source answers. Before, another lookup that finished could remove it. Two failed sources can now be retried at the same time.
- On a phone or a narrow window, the header is one line: New case, Undo, Open and the theme are behind a Menu button. Tables become short lists.
- For a variant on X or Y, outside the two regions that they share, the browser's population worksheet shows gnomAD's hemizygote count: people with one copy of that chromosome, usually males, who carry the variant on it. It also shows the count of each gnomAD group. Both apps name the count in the gnomAD finding. A count that gnomAD does not give is called missing, never 0. The count applies no criterion. Update the browser app and the lookup service together.
- Corrected in the browser: a single-base change typed on the Evidence page, for example under "Look up another variant", was reported as absent from gnomAD when its reference base was wrong or its position was past the end of the chromosome. The lookup now compares the base with the genome before it says "absent", and fails with the reason. The checked variant of a case was not affected. If you kept such an observation, please check it again.
- Corrected: X and Y share two regions, and gnomAD lists them under X only. A variant that was written there on Y was reported as absent from gnomAD. The lookup now fails and names the place on X. If you applied PM2 to such a variant, please check it again.
- Both apps look up small insertions, deletions and duplications (at most 49 bases) in gnomAD and Ensembl VEP, not only single-base changes. Inside a repeat, one such change can be written at several positions, and gnomAD answers "not found" for all but the first. The app reads the genome bases from Ensembl and asks about that first position, so a known variant is not reported as absent. When it cannot find the position, the lookup fails with the reason. ProtVar covers single-base changes only, and combined changes (`delins`) still need a check by hand.
- The desktop app asks the same public sources as the browser: gnomAD v4.1, ProtVar and Ensembl VEP. MyVariant.info is gone, and with it the ALFA frequencies. Ensembl VEP no longer gives frequencies (gnomAD gives them directly), SIFT or PolyPhen-2 (the rules have no limits for them). Observations you kept in a saved case stay.
- The desktop app also hides a found prediction score until you choose one prediction tool. When a case was saved with a tool that the loaded rules lack, the app names that tool.
- You choose one prediction tool for a case before you see any score. In the browser, every found prediction score stays hidden until then; afterwards only the chosen tool shows a strength, and the other scores show no strength. You can change the tool, with a reminder to do that only when it cannot answer the question. The desktop worksheet no longer starts with REVEL selected, and choosing another tool clears the typed score.
- Case files have layout number 4, because the chosen prediction tool is saved. Every older case file still opens. Older versions of the app say that the file comes from a newer ClassiVAR.
- The browser's population and prediction worksheets can take a value that a lookup found, with one click. The population worksheet takes gnomAD's highest continental group and its allele number, not the overall frequency, and says when a founder group carries the variant, when a small group is higher and when gnomAD gives a quality warning. Nothing is applied for you, and "Absent" is never answered for you. When gnomAD saw the variant in any group, the worksheet does not offer PM2 for "Absent". The saved reason names the source and the date until you change a number.
- Rules 0.19.0-draft, still UNVERIFIED: the rule file names the gnomAD groups that count as continental. A custom rule file with a `[population]` section needs `continental_groups` and the calculation `population_group`; copy them from the built-in file. Update the browser app and the lookup service together.
- Corrected in the browser: the PP1/PP4 worksheet counted family evidence (PP1) when only one gene can cause the phenotype, and could offer PP4 from family evidence alone. It now counts PP1 only after you say that more than one gene can cause the phenotype, and refuses it when several variants lie on one allele, as the desktop app does. Please check a case where you applied PP1 or PP4 from this worksheet.
- The desktop app can keep a recovery copy of unsaved work (Settings, Recovery). It is off by default, because the copy holds the whole case and is not encrypted. After a crash the app offers to restore or delete the copy. Saving, clearing or closing the case deletes it. Work is copied within about a second, and two running programs each keep their own copies.
- Case files got layout number 3. Older versions of the app now say that such a file comes from a newer ClassiVAR, instead of showing a technical message. Every older case file still opens.
- When a case was saved with other rules, the desktop app says so until you save the case again. Before, the message could be dismissed. A recovery copy also keeps the name of those rules, in both apps.
- The lookup service sends scores, frequencies and gene ratings as typed values. The browser no longer searches sentences for numbers. G2P records now suggest their inheritance, which the browser did not read before. A PanelApp panel that lists both one-copy and two-copy inheritance no longer suggests "Semidominant": the inheritance stays open for you, as in the desktop app. Update the browser app and the lookup service together.
- Rules 0.18.0-draft, still UNVERIFIED: the rule file now describes the 18 calculations that the program does, such as the population frequency formulas and how family evidence is added, so a reviewer can sign them. No point or limit changed. A custom rule file must contain the section (`[[calculations]]`); copy it from the built-in file.
- Rules 0.17.0-draft, still UNVERIFIED: the five double-counting cautions are now part of the rule file. The file also describes the five safety rules that the program always applies, such as showing a pathogenic result as VUS when the gene link is doubtful. A reviewer signs each one. No class or warning changed. A custom rule file must contain both sections (`[[double_counted_pairs]]` and `[[safety_rules]]`).
- Rules 0.16.0-draft, still UNVERIFIED: the 2015 combining table is now part of the rule file, with a source for every row and a separate sign-off for each of the three later additions. No class changed. A custom rule file must contain the table (`[[combining_table]]`); a file without it is refused.
- A saved case records a fingerprint (SHA-256 hash) of the rule file. When a file has the same version but is not identical, the app says that classes may differ. A case saved before this change opens normally and says "Rule fingerprint unknown". Older versions of the app cannot open these files.
- Rules 0.15.2-draft, still UNVERIFIED: the population worksheet uses an expert panel's PM2 limit for every inheritance. Before, it ignored the limit for a dominant disease and said only that the variant was present. It also asks for a frequency when none is typed, and a frequency of 0 counts only when you confirm that the variant is absent.
- When today's class is held at VUS because you marked the gene-disease link as not established, the comparison with an earlier report of a higher class now says so, with the class the points alone would give. Before, both apps said that the cause of the difference is unknown.
- The browser's Result step says why today's class differs from an earlier report, change by change. You choose the report, or leave it on the latest one. When the report lists no criteria, the page says that it cannot know what changed.
- The browser shows the 2015 combining table with today's evidence marked: which rows are met, and what a row still needs. Both explanations use the same words as the desktop app.
- The browser app downloads about 830 KB less: an unused font is gone. The lookup service no longer offers MyVariant.info, which the browser had stopped using.
- Earlier reports keep their date back to 1950. Before, a report from 1995 reopened as 2000 without a note, an exact date before 2000 made the file unreadable, and older ClinVar evaluation dates became "Date unknown". A saved year outside 1950 to 2100 is now refused with its number, never changed.
- When a case opens and the only fitting PVS1 guide answer was filled in, the app says so.
- An SPDI insertion with an empty deleted part, such as `NC_000017.11:43057062::G`, can be looked up. An SPDI that gives only a deleted length asks for the bases.
- In the browser, Undo takes back a whole typed text instead of one letter. A one-second pause or another edit starts a new step.
- In the browser, an earlier report can record a strength above today's limit, such as PM2 at Moderate from before 2020.
- The browser reads a prediction score written with an exponent (`1.0e-2`) as the number it is.
- The browser population worksheet asks for "Alleles tested in that group (allele number)". The old label, "Observed alleles", could be read as the variant's own count.

- The browser reads variant descriptions exactly as the desktop does. Its score badges, points and review groups come from the loaded rules, also for a custom rule file. A genome build written after the protein change is read, no longer ignored. Prediction scores without a sourced limit no longer have a colour.
- A damaged case file is refused with the name of the wrong field. Unknown fields in a saved identity are no longer dropped silently.
- In a narrow desktop window, Page Up, Page Down, Home and End scroll the criteria again after the Result step was open.
- Guided review on the desktop suggests a question with a kept observation before one without.
- Start a guided variant review or investigate a ClinVar report from the opening screen. Each guided step offers an explanation. Review progress and counted criteria are shown separately.
- Keep sourced observations from MyVariant.info or Ensembl VEP for supported GRCh38 substitutions. Imported lab explanations, citations and code mentions stay separate from the curator’s decisions.
- Compare eligible reports, inspect citation overlap and save the report chosen for comparison. Explore how a single unresolved question could change an existing class without changing the case.
- Preview fonts and layout in Settings and reset each group independently. Windows defaults to Segoe UI and Consolas and respects saved font choices.
- Address review findings: never upgrade copied evidence; clear stale variant/ClinVar async state; require complete human reviewed-rule signoffs; reject unknown rule/case fields; harden `CASE_FORMAT=2` case validation, dates, MONDO ids and size limits; preserve safe `max_strength`/`levels`; normalize invalid ClinVar dates; fail safe on close; add CSpec offline contracts, URL encoding and bounded output; clarify selected-report comparison; refresh documentation.
- Rules 0.15.1-draft remain UNVERIFIED. New assessments with both PS2 and PM6 withhold the class. Earlier records keep both. The population and prediction helpers reject inconsistent or out-of-range inputs.
- A failed variant check cancels an older pending answer. Local diagnostics are optional.
- Load external rules with `RuleSet::parse_external`. Human approvals must match the complete file. Rule sets and scored assessments expose read-only details.
- The ERepo report now measures final classes, alternative table results and withholding independently. Release builds include checksums and cannot overwrite an existing published version through the normal workflow.
- `clinvar_variation_id` now takes `&App` and returns no id when the checked variant name no longer matches the current input.

## 1.0.0 (2026-11-22)

The first release with installers. ClassiVAR explains how the ACMG/AMP criteria
you choose lead to a variant classification, and how today's evidence compares
with earlier lab reports.

**Research use only. Not a clinical reporting system.** The rules (v0.14.0-draft)
are still **UNVERIFIED**: no qualified human curator has signed them off, and
every class on screen says so.

### What it does

- Explains a class with a dial, a column or a track, a breakdown by kind of
  evidence, the 2015 combining table, and what would change the class.
- Checks a variant with the ClinGen Allele Registry (HGVS, VCF, SPDI, ClinVar
  VCV, dbSNP rsID or ClinGen CA id), and shows the identity it returned: MANE
  Select name, protein change, both genome builds and the ids.
- Checks a gene with ClinGen gene-disease validity, Gene2Phenotype and
  PanelApp (England and Australia), one line per source.
- Imports earlier lab reports from ClinVar, and compares each with today's
  evidence under today's rules.
- Saves and opens case files (`*.classivar.json`).
- Offers a ten-step guided assessment with review progress, alongside Free
  mode using the same evidence. Helper proposals count only when applied.
- Saves and reopens "Does not apply" and "Deferred" review decisions and
  optional context answers with the case.
- Offers optional consequence and splicing questions with sourced hints.
  Answers and hints never apply criteria or change the score.
- Offers Keep, Replace and Reconsider when a helper proposal conflicts with
  applied evidence; replacement names every criterion it will remove.

### Changes since the development builds

- An explanation tool, not a teaching tool: the Learning switch is gone, each
  criterion's rule text opens on demand ("More"), and the fictional demo case
  is removed. The opening screen shows the empty dial.
- The window opens maximized. The reports rail and the editor sheet grow with
  the window, and the explanation sections sit side by side when there is room.
- Clearer results after a check: the checked variant and the gene sources
  each have their own card; the editor is grouped into Variant, Gene,
  Condition and Earlier reports.
- Each report in the rail marks its own class on its scale.
- A two-part Light / Dark switch.
- An app icon, a release build without a console window, and the licence texts
  of every bundled package (`THIRD-PARTY-LICENSES.html`).

### Known limits

- The guided questions, hints and step order await human curator review.
  Progress shows which criteria have been reviewed, not class stability.
- The installers are unsigned unless the release was built with signing
  certificates (see `docs/RELEASE.md`). Windows then shows a SmartScreen
  warning; macOS asks you to allow the app in System Settings.
- The macOS app has been built in CI but not yet run by a person on a Mac.
- Copy-number, mitochondrial, somatic and low-penetrance variants use other
  frameworks and are out of scope.
