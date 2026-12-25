# Product Requirements: ClassiVAR

Status: draft, updated 2026-12-25.
Background and decisions: see `docs/design/design-brief.md`.

## 1. Summary

A first review should lead from a checked coordinate to a sourced observation and a deliberate decision. A report review should expose what the lab documented and which citations overlap. Reading a guide, saving a finding and exploring a hypothetical result leave the score unchanged.

ClassiVAR helps curators examine a laboratory's published reasoning and build an independent interpretation for a variant and disease. Each finding can be linked to a source, a report and one or more criteria. The curator decides what counts. The workbench explains the result, disagreements and remaining gaps under the loaded rules.

## 2. Problem

A new curator can follow the ACMG/AMP criteria one by one but cannot yet see the whole picture. Two situations are especially hard:

- **A reported variant** is already classified VUS, VUS-low, Likely Pathogenic or Pathogenic. How did it get there? Does it still hold? Should it go up or down?
- **A never-reported variant** needs a different, evidence-first path.

Reading a paper does not show how evidence adds up. Seeing it does.

## 3. Users

> **Changed 2026-11-22:** ClassiVAR is an explanation tool. The learning layer (F5), the practice shelf (F8), lessons and practice cases below were dropped; a criterion's rule text opens on demand. They are kept as history.

1. **Primary:** the owner, learning curation while doing it.
2. **Later:** colleagues on the owner's team (Windows and macOS), after a qualified reviewer has checked the content.

> **Changed 2026-12-25:** the browser app is the main product. It keeps the rule "no account, no server storage of cases". The desktop app stays supported.

## 4. Goals

- Show any classification as a visual breakdown: evidence blocks, points scale, class.
- Support two curation paths: new variant, and reported variant.
- Teach on the spot: a rule, its source and an example, one click away.
- Check gene facts in public sources (ClinGen, Gene2Phenotype, PanelApp), with manual override.
- Keep rules in data files with sources, so updates are data changes.
- Be polished enough to present from, and to share with a team.

## 5. Non-goals

- Not a validated clinical reporting system.
- Does not store patient names or identifiers.
- Does not replace the curator's judgment or silently classify.
- No accounts and no server storage of cases in the first versions. The lookup service sees only a public identifier.

## 6. Safety principles (anti-goals made concrete)

The app fails if it silently classifies a variant, or gives a wrong answer with confidence. So:

1. **The curator applies every criterion.** The app adds up and explains. Suggestions are allowed later, but never applied automatically.
2. **Every result shows its basis:** the criteria, the rule-set version, the sources, and the review status ("UNVERIFIED" until a reviewer signs off).
3. **Missing, conflicting or out-of-scope evidence is shown as such.** The app says "needs expert judgment" instead of guessing.
4. **Fetched data shows its source and date.** A failed lookup is shown as a failure, never as "nothing found".
5. **It warns about common mistakes:** double-counting, conflicting criteria, discouraged criteria, changed strengths.
6. **No invented numbers.** VUS sub-tier cut-offs stay empty until official ranges exist (see section 9).

## 7. Functional requirements

| ID | Requirement | State on 2026-12-25 |
|---|---|---|
| F1 | Load a rule set from a data file; reject rules without a source | Built |
| F2 | Apply criteria with adjustable strength; compute points and class | Built |
| F3 | Also show the ACMG/AMP 2015 combining-table class and flag disagreement | Built |
| F4 | Points scale, evidence lanes, "what would change it", warnings | Built |
| F5 | On-demand plain-language rule, note and source per criterion | Built |
| F6 | Reported-variant view: record what each lab used, compare with today | Built |
| F7 | Gene checks: gene-disease validity, existing gene-specific rule set; manual override | Built |
| F8 | Practice shelf | Not built; dropped 2026-11-22 |
| F9 | Import a ClinVar record | Built |
| F10 | Gene-specific rule sets (ClinGen expert panels) layered over generic rules | v2 |
| F11 | Fetch population and prediction data | Built in both apps: gnomAD, ProtVar, VEP. The browser can copy a value into its worksheet; the desktop shows values as text |
| F12 | Saved re-check list with rule-set version and date | v2 |
| F13 | Slide and PDF export | v2 |
| F14 | VUS sub-tiers with official numeric ranges | when published |

## 8. Non-functional requirements

- **Correctness over speed.** The scoring is covered by automated tests, including the 2015 table rows.
- **Privacy.** Cases stay in local files; no accounts and no stored cases on a server. In the browser, lookups go through the ClassiVAR lookup service, which receives the identifier only. Check variant sends only the parsed variant description or identifier to the ClinGen Allele Registry. Import sends only the checked numeric variation ID to NCBI ClinVar. Gene checks query public sources by gene symbol, ClinGen CSpec also by gene symbol, or download a reference file. Case notes, lab history, conditions and evidence stay local. Local-only does not mean a case is non-sensitive: do not put patient names, patient identifiers, or sensitive free-text details in variant, condition, reason, source, or record fields.
- **Offline.** Everything except lookups works without internet.
- **Platforms.** A current web browser. The desktop app runs on Windows and macOS.
- **Accessibility.** Color is never the only clue. Keyboard use and visible focus. Light and dark themes.
- **Readable code and data.** A reviewer who is not a programmer can read and edit a rule file.

## 9. Open items

- **VUS sub-tier numbers:** both source papers (Bennett 2025, Mighton 2026) describe the tiers in words only. Point ranges will come with the revised ACMG standards (SVCv4.0, not yet published). The rule file has the slots; they stay empty until then.
- **OMIM data-service key:** requested by the owner, pending.
- **Content review:** a qualified reviewer checks the rules before anyone else relies on them.
- **Rule content:** each entry names its source, and two audits compared the entries with those sources (`docs/review/RULE-AUDIT-2026-12-02.md`). A qualified human has not signed them off.
- **SVCv4.0:** will probably change more than the VUS tiers. The engine must be able to hold two rule-set versions.

## 10. Success criteria

For the owner: after using it on real variants for a month, they can explain, for a reported variant, why it has its class and what would move it, without the app.
For the product: a reviewer signs off the rule set, and a colleague can install and use it unaided.
