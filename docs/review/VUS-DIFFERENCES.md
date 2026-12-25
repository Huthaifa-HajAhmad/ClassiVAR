# When the panel reported uncertain significance

## Four Benign results and 388 Likely benign results

The [benign regression tests](../../crates/classivar-core/tests/erepo_benign.rs) track the four Benign results individually and check the breakdown for Likely benign. These are historical replays from the same fixed snapshot. The numbers measure differences, not which classification is correct.

| Allele | Panel | Recorded evidence | Net points | Final class and extended table |
|---|---|---|---:|---|
| CA180669 | Hearing Loss | PM3, PP1, PP4, BA1 | −4 | Benign |
| CA200650 | ACADVL | BA1, PP4 | −7 | Benign |
| CA245507 | Limb Girdle Muscular Dystrophy | PP3, BA1 | −7 | Benign |
| CA8337646 | ACADVL | BP4, BA1, PP4_Moderate | −7 | Benign |

All four trigger a warning for mixed evidence. None matches an allele in the July 2018 BA1 list. The pathogenic evidence in each record falls below six points and meets no pathogenic table row. BA1 then stands alone. This explains why CA180669 receives Benign even though −4 points alone would give Likely benign. Neither method matches the panel on these four records.

Among the 388 Likely benign results, 256 have only one Supporting benign criterion. The app now names it in the comparison card. The alternative table gives uncertain significance for all 256 and 67 more, Likely benign for 63, and Benign for CA000456 and CA020488. The combined benchmark counts only the 323 table matches as agreements among these 388 differences.

## Sixteen likely pathogenic or pathogenic results

ClassiVAR replayed the [fixed ERepo snapshot](../../crates/classivar-core/tests/data/erepo-2026-11-21.tsv) using rules 0.15.1-draft and the recorded evidence strengths. Of the results expert panels classified as uncertain (VUS), the app classified 15 as likely pathogenic (LP) and one as pathogenic (P). The extended 2015 table gave 14 LP and two P. Neither method reproduced the panel result in these 16 cases.

The [regression tests](../../crates/classivar-core/tests/erepo_vus.rs) track the exact allele, panel, evidence, points, classes and warnings. A change should prompt investigation. The snapshot does not include the panels' explanations, their gene-specific rules or the strength of the gene-disease link. The tables explain how the app scored the evidence. They cannot establish the correct classification.

## Four records with one supporting benign criterion

The engine flags conflicting evidence in all four. Subtracting one point leaves at least six, and a single supporting benign criterion does not meet a benign row in the extended table. The engine therefore shows a class. For CA308126441, the point total drops from ten to nine while the table still gives P. For CA397832443, the app also warns about possible double counting of PP4 and PS4.

| Allele | Panel | Met criteria | Points (`+` / `-` / total) | `points_class` / `class()` | `classic_class` |
|---|---|---|---|---|---|
| `CA125340` | Hemoglobinopathy VCEP | `PM3_Strong, PS4, BP4, PS3_Supporting, PP1_Moderate, PM2_Supporting` | `12 / -1 / 11` | `P` / `P` | `P` |
| `CA308126441` | Malignant Hyperthermia Susceptibility VCEP | `BS2_Supporting, PS3_Moderate, PS4_Supporting, PM1_Supporting, PP1_Strong, PP3_Moderate` | `10 / -1 / 9` | `LP` / `LP` | `P` |
| `CA229334` | Phenylketonuria VCEP | `PM2, PP4_Moderate, PM3_Strong, BP4` | `8 / -1 / 7` | `LP` / `LP` | `LP` |
| `CA397832443` | TP53 VCEP | `PS4, PP1, PP4, PM2_Supporting, BP4` | `7 / -1 / 6` | `LP` / `LP` | `LP` |

## Five records with PVS1 and PM2 at Supporting

PVS1 contributes eight points and PM2 contributes one. The resulting nine points give LP. The extended table also gives LP for one Very Strong and one Supporting criterion. The dash identifies a record without an allele ID in the snapshot.

| Allele | Panel | Met criteria | Points | `class()` / `classic_class` |
|---|---|---|---|---|
| `CA386951959` | Monogenic Diabetes VCEP | `PVS1, PM2_Supporting` | `9` | `LP` / `LP` |
| `CA2695237640` | Rett and Angelman-like Disorders VCEP | `PVS1, PM2_Supporting` | `9` | `LP` / `LP` |
| `CA2499215129` | Congenital Myopathies VCEP | `PVS1, PM2_Supporting` | `9` | `LP` / `LP` |
| `-` (line 11179) | Leber Congenital Amaurosis/early onset Retinal Dystrophy VCEP | `PM2_Supporting, PVS1` | `9` | `LP` / `LP` |
| `CA340742522` | Leber Congenital Amaurosis/early onset Retinal Dystrophy VCEP | `PVS1, PM2_Supporting` | `9` | `LP` / `LP` |

## Seven other records with only pathogenic evidence

Each total is between six and nine points. All seven combinations also meet an LP row in the extended table.

| Allele | Panel | Met criteria | Points | `class()` / `classic_class` |
|---|---|---|---|---|
| `CA351736` | RASopathy VCEP | `PP2, PS3, PM1, PM2` | `9` | `LP` / `LP` |
| `CA16020798` | Phenylketonuria VCEP | `PS3_Supporting, PM5, PP3, PP4, PM2_Supporting, PM3_Supporting` | `7` | `LP` / `LP` |
| `CA011635` | Cardiomyopathy VCEP | `PM2, PM1, PP3, PS4_Supporting` | `6` | `LP` / `LP` |
| `CA915940530` | Platelet Disorders VCEP | `PM2_Supporting, PP4_Strong, PM3_Supporting` | `6` | `LP` / `LP` |
| `CA8815129` | Lysosomal Diseases VCEP | `PP4_Moderate, PP3, PM2_Supporting, PM3` | `6` | `LP` / `LP` |
| `CA7511008` | Limb Girdle Muscular Dystrophy VCEP | `PP3, PP4, PM3_Strong` | `6` | `LP` / `LP` |
| `CA91168317` | Lysosomal Diseases VCEP | `PM2_Supporting, PM3_Supporting, PP3_Moderate, PM5_Supporting, PS3_Supporting` | `6` | `LP` / `LP` |
