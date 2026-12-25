# Guide for the rule reviewer

This page is for the qualified person who checks ClassiVAR's rules, for example a variant scientist or a clinical geneticist. You do not need to read program code. A developer prepares the files and enters your decisions if you prefer that.

ClassiVAR adds up the ACMG/AMP criteria that a curator (the person who classifies the variant) chooses. Your review decides whether its rules agree with the published guidelines. Until every entry has your approval, the app shows `UNVERIFIED` with every class.

## What you need

- **The [review packet](REVIEW-PACKET.md).** It lists every entry to sign, with the earlier checks by AI models. Those checks help you find the right table in a paper. They are not approvals.
- **The [rule file](../../rules/acmg-amp-points.toml).** It is plain text. It holds the full content of each entry; the packet shows only a summary. For example, `guide:PVS1` in the packet says "9 answers", and the nine answers are in the rule file under criterion PVS1. The packet says only "table" for a helper table, such as `population`.
- **The papers.** Every entry names a source, and `[[sources]]` in the rule file gives its citation and link.

## What to check

| Entry in the packet | Question to answer |
|---|---|
| `points`, `class_min_points` | Are the points for each strength and the lowest total for each class those of the source? |
| `combining_table`, `combining_addition:…` | Does each row need the same strengths and give the same class as the source? Each later addition is its own entry, because it rests on another paper. |
| `vus_tiers` | Do the descriptions agree with the source? No number depends on them. |
| `criterion:…` | Are the wording, the default strength and the highest allowed strength right? |
| `guide:…`, `gene_level:…` | Does each answer give the strength that the source gives? |
| `exclusive:…`, `double_counted:…`, `cap:…` | Is it right to refuse, warn about or limit these two criteria together? |
| `safety_rule:…` | Should the program always do this? |
| `calculation:…` | Is the formula or method that of the source? Look at what happens exactly at a limit: "above" and "at or above" are different rules. |
| `predictor:…`, `functional`, `locus_evidence`, `non_segregation`, `de_novo`, `pm3`, `population`, `ba1_exceptions` | Compare every number and condition with the table in the source. |
| `path:…`, `fact:…`, `hint:…` | Is every criterion under a sensible question, and does each hint say what its source says? These entries guide the review. They add no points. |

**"This program's own choice"** marks an entry that goes further than its source or differs from it. The paper alone cannot settle it. Decide whether the choice is acceptable, and write your reason in the note.

**Safety rules and calculations** are done by the program code. The rule file describes them in words. Automatic tests try each one with example values, including values at the limits. They do not prove that a description is complete. If a description leaves you unsure what happens in a case, ask for that case to be tested. A name such as `ba1_frequency` or `cap_points` in a description is a number in one of the tables of the rule file; search for the name to find it.

## How to record a decision

Give each entry one of these verdicts:

| Verdict | Use it when | Does it approve the entry? |
|---|---|---|
| `matches source` | The entry agrees with the source. | Yes |
| `matches source, reading noted` | It agrees, but the source leaves room for interpretation. Write your reading in the note. | Yes |
| `corrected` | You found a mistake, and the file you are signing contains the correction. | Yes |
| `disagrees` | The entry is wrong or not acceptable. Write what should change. | No |
| `not checked` | You did not check it. | No |

A decision looks like this in [`rules/review-signoff.toml`](../../rules/review-signoff.toml):

```toml
[[signoff]]
item = "calculation:population_bs1"   # the entry name, as in the packet
reviewer = "Your full name"
kind = "human"
date = "YYYY-MM-DD"
verdict = "matches source"
rules_sha256 = "the fingerprint of the exact file you reviewed"
checked_against = "The paper, with its table or page"
note = "Anything the next reader should know"
```

## In which order

1. Review the draft. Send every `disagrees` with its reason to the developer.
2. The developer corrects the file and prepares the final version, with your name, the date and the status `reviewed` in it.
3. Check that final version and sign every entry. The fingerprint (SHA-256, a code that changes when any letter of the file changes) ties your approval to that exact file.

One changed letter in the file makes all approvals for it invalid, so sign last. An approval counts only for the file with that fingerprint. If anyone signs `disagrees` or `not checked` for the same file, it cannot be called reviewed until that is resolved. The technical steps, with the command for the fingerprint, are in [DEVELOPING.md](../DEVELOPING.md#human-review-of-external-rules).

## What your approval does not mean

It says that the rules agree with their sources. It does not make ClassiVAR a clinical reporting system, and it does not say that a curator chose the right criteria for a patient.
