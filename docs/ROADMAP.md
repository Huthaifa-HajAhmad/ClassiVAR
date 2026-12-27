# Roadmap

What is true today, what comes next, and what needs the owner. Keep this page short: when a step is finished, move its details to `docs/history/`. The work log before 25 December 2026 is in [the history file](history/ROADMAP-until-2026-12.md); the browser log is in [WEB-WORKBENCH.md](WEB-WORKBENCH.md).

## Where the project stands

- **The browser app is the main product** (decided 2026-12-25). It needs no installer and no signing, and it runs the same Rust engine as the desktop app. The desktop app stays supported, but gets no new features until the browser can do everything the desktop does. One exception: the desktop can now keep a recovery copy of unsaved work, which the browser already could.
- **The rules (0.19.0-draft) are UNVERIFIED.** No qualified person has signed them off. Every class says so.
- **Nothing is released.** There is no installer on the releases page and no public website. Both apps are run from the source code.
- **The engine is checked against 13,864 ClinGen expert-panel records**, natively and as WebAssembly (the form the browser runs). Both give the same results.

## Next steps

### 1. Correct what is wrong (done)

- [x] Report dates before 2000, rebuilt guide answers, SPDI insertions, browser Undo, strengths of earlier reports, scores with an exponent.
- [x] Documents that describe the product as it is; unused files removed.
- [x] An expert panel's PM2 limit counts for every inheritance, not only recessive.

### 2. Give the browser what the desktop has

- [x] Say why today's class differs from an earlier report.
- [x] Show the 2015 combining table: the row that is met, and what the nearest row still needs.
- [x] Let the curator choose the report to compare with.
- [x] Use the same public sources in both apps: gnomAD, ProtVar and Ensembl VEP. The desktop asked MyVariant.info before.

### 3. Make the rules reviewable, then released

- [x] Move the 2015 table rows from code into the reviewed rule file.
- [x] Do the same for the double-counting pairs, and describe the safety rules that stay in code (such as the doubtful-gene limit) in the rule file, so the sign-off covers them.
- [x] Describe the calculations that stay in code (19, such as the population formulas of Whiffin 2017), so a reviewer can sign them.
- [ ] A qualified human reviews every rule entry. The [reviewer guide](review/REVIEWER-GUIDE.md) says what to check and how to sign.
- [ ] A curator completes the [first-use walkthrough](review/FIRST-USE.md).
- [ ] A signed release.

### 4. Turn lookups into usable values

- [x] The lookup service sends numbers as numbers, with their tool or kind, not inside a sentence. The TypeScript types are generated from the Rust ones.
- [x] A found frequency or score can fill the matching worksheet. The curator copies it with one click and still decides whether to apply it.
- [x] Ask for one prediction tool before showing scores or strengths, because seeing all of them first invites picking the one that fits (Pejaver 2022 asks for one tool chosen in advance). The choice is saved in the case, and both apps use it.
- [x] Small insertions, deletions and duplications (at most 49 bases), not only single-base changes. A combined change (`delins`) is not asked about: gnomAD lists its parts separately, so "not found" would not mean that nobody carries it.
- [x] Show how many people carry an X or Y variant on their only copy (hemizygotes), with the gnomAD group.

### 5. Newer and gene-specific rules

- [ ] ClinGen expert-panel rule sets, applied over the general rules.
- [ ] SVC v4.0, the next ACMG/AMP/CAP/ClinGen standard, beside today's rules once it is published. It was not published on 2026-12-25.

### 6. Run it for other people

- [ ] A hosted lookup service with a cache, request limits, configuration and a privacy notice.
- [ ] A report to export.
- [ ] A notice when new public data could change a saved class. Shared workspaces need accounts and storage, so they come last.

## Needs the owner

- **A qualified reviewer** for the rule file. Nothing can be called "reviewed" before that.
- **Hosting**: where the public site and the lookup service run, and who pays for them.
- **BA1 with pathogenic evidence, please confirm.** The class is withheld when BA1 is applied together with evidence that meets any pathogenic row of the 2015 table, or whose points alone reach Likely pathogenic (such as PVS1). BA1 with weaker pathogenic evidence stays Benign.
- Before release: a check with a screen reader, a check in Safari, and one hand check of the desktop app on a Mac (including the first run of the universal macOS build in `release.yml`).

## Changes to clinical rules

Every change to points, limits, classes, exclusive pairs or guide strengths is listed here with its source and its test. Changes before 25 December 2026 are in [the history file](history/ROADMAP-until-2026-12.md).

- **Rules 0.19.0-draft (2026-12-25): the continental groups are named.** BA1 asks for the frequency in a continental population (Ghosh 2018). The rule file now lists which gnomAD v4 groups count: African/African American, Admixed American, East Asian, European (non-Finnish) and South Asian. The source names no gnomAD v4 groups, so the list is this program's own choice, **and a reviewer should confirm it**. It is used only to fill the population worksheet from a lookup. No point or limit changed. Test: `the_highest_continental_group_is_read_and_founder_groups_are_only_reported`.
- **Rules 0.18.0-draft (2026-12-25): the calculations stay in code and are described in the rule file.** No point or limit changed. Each description names its source and says what happens exactly at a limit. Thirteen are marked as this program's own choice, because they go further than their source or differ from it. The program refuses a file that leaves one out. Test: `the_program_does_what_each_described_calculation_says`; a new calculation does not compile there until it has its own case.
- **Fix in the browser (2026-12-25): when PP1 may be counted.** Source: ClinGen 2024 (Biesecker), as in the desktop app. When only one gene can cause the phenotype, family evidence adds no points; before, the browser added them and could offer PP4 from family evidence alone. The browser now also waits for the curator to say that other genes can cause it, and refuses PP1 when several variants lie on one allele. Tests: `the_program_does_what_each_described_calculation_says`, `helper_readers_delegate_to_core_for_all_seven_helpers` and the family evidence tests in `HelperPanel.test.tsx`.
- **Rules 0.17.0-draft (2026-12-25): the safety rules stay in code and are described in the rule file.** As settings, a wrong rule file could switch them off. The program refuses a file that leaves one out, and a test holds each description against what the program does. The double-counting cautions are plain data. Rows, cautions and safety rules that go further than their source, or differ from it, are marked as this program's own choice.
- **Rules 0.16.0-draft (2026-12-25): the 2015 table is data in the rule file.** The rows and their classes are the same as before: a test compares them with the earlier conditions over all 390,625 combinations of counts, and the ERepo benchmark did not change. A rule file without the table is refused, because using built-in rows for it would hide a mistake.
- **Rules 0.15.2-draft (2026-12-25): an entered PM2 gene limit counts for every inheritance.** Before, the population worksheet ignored it unless the disease was recessive. Sources: the ClinGen PTEN panel (Mester 2018, below 0.00001) and the MYH7 panel (Kelly 2018, below 0.004%), both for dominant disease. The strength stays Supporting. A typed frequency of 0 gives PM2 only when the curator also answers that the variant is absent, because 0 can mean that nobody was tested at the site. Without an entered limit no reading changed. Tests: `a_frequency_of_zero_is_pm2_only_when_absence_is_confirmed`, `a_panels_pm2_limit_counts_whatever_the_inheritance`.

## Research backlog

- PM6 at Very Strong: which parentage rows allow it, and how later panels use it. Notes are in the history file.
- PVS1 strengths from an RNA assay (Walker 2023).
