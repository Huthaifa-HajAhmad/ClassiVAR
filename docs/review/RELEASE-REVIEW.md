# Release review for research use

**Rules 0.17.0-draft remain UNVERIFIED.** This is a software and source comparison. No qualified human approval is on file. The app explains the evidence a curator chooses. It cannot establish the correct criteria for a patient or support clinical reporting.

## What the evidence shows

The [fixed ERepo benchmark](BENCHMARK-erepo.md) replays recorded evidence from 13,864 expert-panel records. It does not test how a user chooses criteria, the reliability of a lookup, or the clinical performance of new helper suggestions.

Of 13,578 records with evidence, the final class equals the panel class in 12,578 (92.64%). The extended 2015 table agrees in 12,898 (94.99%). Either method agrees in 13,342 (98.26%). These sets overlap. In 307 of the 314 withheld cases the table matches the panel. Five records could not be scored.

Of the panel results marked uncertain, 388 receive a likely benign final class, four benign, 15 likely pathogenic and one pathogenic. The test against crossing directly between benign and pathogenic classes cannot detect these differences. A change in the numbers requires investigation. Agreement alone is insufficient to approve a scoring method.

Both methods classify all [16 uncertain-to-pathogenic differences](VUS-DIFFERENCES.md) on the pathogenic side. Four include a single supporting benign criterion. Five use PVS1 and supporting PM2. The other seven contain only pathogenic evidence in different combinations. The snapshot lacks the reasoning behind each panel decision. Switching to the alternative table would leave all 16 differences unresolved.

The [benign breakdown](VUS-DIFFERENCES.md) also tracks the four records for which both methods give Benign despite the panel's uncertain classification. Of the 388 Likely benign results, 256 have only one Supporting benign criterion. The table agrees with the panel in 323 of the 388.

## Applying current rules to the recorded inputs

The main benchmark uses historical strengths. A [separate diagnostic](../../crates/classivar-core/tests/erepo_benign.rs) tries the same inputs under current criteria with no invented answers, no automatic strength adjustments and no patient context. This tests which inputs can be used unchanged. It cannot measure performance on complete new assessments.

Of 13,578 rows with evidence, 4,677 were rejected. Missing PVS1 guide information alone accounts for 2,756, disallowed strengths alone for 1,549, and both for 372. A total of 1,598 rows contain Moderate PM2. These overlap the rejection categories.

The remaining 8,901 scored. The engine withheld 197 classes, including 16 PS2 and PM6 conflicts, four cases meeting both sides and 177 over a combined limit. The displayed class matched the panel in 8,137 rows and the alternative table in 8,277. The 16 conflicts here are a different group from the 16 uncertain results classified as likely pathogenic or pathogenic in the historical benchmark.

## Source checks

| Area | Finding |
|---|---|
| Point totals | The boundaries match [Tavtigian et al., 2020, Table 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC8011844/). The [published comparison of scales](https://academic.oup.com/view-large/540312073) also gives the four weights. BA1 has independent stand-alone behavior. |
| Alternative table | The starting rows follow [Richards et al., 2015, Table 5](https://pmc.ncbi.nlm.nih.gov/articles/PMC4544753/). ClassiVAR extends them, including two very strong criteria, one very strong plus one supporting, and one moderate benign. Treat this as the extended table. |
| De novo observations | [ClinGen SVI v1.1](https://www.clinicalgenome.org/site/assets/files/3461/svi_proposal_for_de_novo_criteria_v1_1.pdf) combines confirmed and assumed observations before assigning one strength. New use of both PS2 and PM6 now withholds the class. This safeguard is specific to the app. Historical records keep their original counts. |
| Predictor inputs | [dbNSFP 4.9a](https://grr.iossifovlab.com/hg38/scores/dbNSFP4.9a/index.html) and [MutPred2](https://pmc.ncbi.nlm.nih.gov/articles/PMC7680112/) support the 0 to 1 input limits. BayesDel allows negative scores. Observed extrema in a particular database are not a universal range for that tool. |
| Population inputs | A claim of absence cannot accompany a positive observed or filtering frequency. A zero BA1 or BS1 threshold is invalid. The [BA1 guidance](https://pmc.ncbi.nlm.nih.gov/articles/PMC6188666/) has exceptions. The app checks the dated July 2018 list only for an identified allele. |
| Family observations | All 23 diagnostic yield rows and four family weights match [Biesecker et al., Tables 2 and 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC10806742/). PP1 and PP4 share a five-point limit. The paper caps the total. The app asks the curator to revise an over-limit selection before showing a class. |
| Earlier reports | [Biesecker and Harrison](https://pmc.ncbi.nlm.nih.gov/articles/PMC6709533/) recommend discontinuing PP5 and BP6. New totals exclude them. Historical records retain the evidence as recorded. |

The ten guided steps cover all 28 criteria once each. This checks completeness of navigation. It does not establish that the order of the steps, the two optional questions or the wording of all 17 hints has been independently validated. [Walker et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10357475/) discuss exceptions to the general splicing guidance, including gene-specific intronic boundaries.

As of 2026-12-13 all 85 items of that time had an AI source comparison. The 13 entries that moved from code or were first described on 2026-12-25 are marked "not checked". For the ten steps and two optional questions this covers how the categories map to the criteria. Their order and presentation are app choices. The 17 hints were compared with the cited recommendations. The RNA guidance now distinguishes splicing evidence from separate protein effects as specified in [Walker et al., Table 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC10357475/). The optional answers influence which hints are shown. They never determine which evidence counts.

The [ACMG statement, page 2](https://doi.org/10.1016/j.gim.2026.102583) describes high and middle uncertainty in words. The low-tier observation in [Bennett et al., Table 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC12181064/) applies to Mendelian outcomes in four laboratories during their study. These sources supply no numerical ranges in ClassiVAR. No item has human approval.

## Pairs found in the fixed snapshot

Splitting each row's met criteria at commas and stripping strength suffixes gives these counts. These are observations about historical use. The snapshot does not identify the assay, individual or transcript behind each code.

| Pair | Rows | Distinct panel names | Interpretation |
|---|---:|---:|---|
| PS2 and PM6 | 26 | 4 | Historical scores are preserved. Of the 26, 16 score with a conflict under current rules and ten require input changes first. |
| BP7 and PP3 | 1 | 1 | ENIGMA record CA013138 uses BP7 Strong, PP3 and BS4. Check which effect each code describes. |
| PM4 and BP3 | 0 | 0 | Check whether the same in-frame event is being described as both repetitive and non-repetitive. |
| BP1 and PP2 | 0 | 0 | Check the gene and disease mechanism behind both claims. |
| PVS1 and PS3 | 125 | 21 | Check for independent functional evidence. The same splice effect cannot be counted twice. |
| PS1 and PM5 | 18 | 9 | The snapshot contains nine distinct panel names, despite the earlier count of eight. Check that the observations are distinct. |

Only one row matched an allele on the BA1 exception list. It used neither BA1 nor BS1, so this snapshot cannot test whether the app handles those exceptions correctly.

## Outstanding scientific questions

- The app lowers pathogenic results to uncertain when the gene link is doubtful and preserves benign results. [Richards et al., 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4544753/) describes a broader uncertainty rule for reported variants in genes of uncertain significance. This difference needs qualified review.
- Review how to handle simultaneous criteria when they may refer to different observations, including BP7 with PP3 and PM4 with BP3. A blanket exclusion would require a source and tests. The app withholds on a breached combined limit until the curator revises the evidence.
- The [ClinGen BA1 exception list](https://www.clinicalgenome.org/docs/ba1-exception-list/) still linked to the July 2018 file on 2026-12-13. All nine gene, ClinVar and Allele Registry identifiers match. This does not establish completeness or a general BS1 exclusion. Check disease-specific limits. An unchecked variant cannot be matched by allele identifier.
- Confirm the assay prerequisites for entered OddsPath values, the interpretation of zero, and when PP1 and PP4 can share observations. Do not infer that a test of an arithmetic boundary verifies the validity of the observations.
- The [review packet](REVIEW-PACKET.md) retains earlier AI notes, including unchecked entries. Multiple entries can record different dates for one item. These records do not constitute clinical validation.

## Local Windows verification on 2026-12-13

The Windows merge gate passed with 640 offline Rust tests and 36 Python tests. All nine live-service tests and five parser replay tests passed separately. The headless window test checks the report date label, year and Remove record button at 100%, 115% and 130% text size. The single-criterion comparison was also checked in the release window with BP1 at Supporting strength.

The Windows smoke script passed on the release executable using temporary settings. At 960 × 600, the report date, year controls and full Remove record label fit in the editor in both light and dark themes.

An offline simulation of the release upload step exercised draft creation, replacement and refusal of a draft with an extra installer. The simulation used a local stand-in for GitHub and uploaded nothing.

The local unsigned NSIS installer built successfully. Its SHA-256 listing passed the merge check. Extracted copies of the executable, both licenses and both third-party notice files matched the build inputs byte for byte. Installation, removal, signing, the macOS build, the hosted workflows and the Linux proof and fuzz runs remain unverified for this revision.

## Release decision

Keep the research-use warning on all outputs. Use the [installer checklist](../RELEASE.md) before publishing. Recheck both operating systems, signing, the downloaded checksums and a clean installation. A human-reviewed designation requires independent approval for every item against the exact final file.
