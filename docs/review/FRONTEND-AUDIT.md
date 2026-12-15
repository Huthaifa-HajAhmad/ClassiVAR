# Frontend audit and consolidation (2026-12-14)

Scope: every screen of the desktop window on the `feat/ui-consolidation` branch, started from release 1.0.0 with the guided review (commit f6c0745). Screens were captured in light and dark at 1240 × 900 and 960 × 600 with the real RYR1 case (CA024770) and an empty case. The rules that came out of it are in [DESIGN.md](../design/DESIGN.md); the HTML prototype is [consolidated.html](../design/prototype/consolidated.html).

## Findings

| # | Finding | Evidence before | What it became |
|---|---|---|---|
| 1 | **No single map of the work.** About twelve separate on/off flags (welcome, case details open, primer, summary, timeline, explain step, investigation open, reading, guided step, guide, helper, gene cards) decided what the window showed. Each page had its own Back; some actions appeared in two or three places ("Find public evidence", "Go to Variant type", "Clear case" and "New case", "Investigate"). The right column switched between "Review progress" and the explanation, so the class moved. | Case details were a page that opened over the criteria; the evidence search was a fourth kind of page; "Reported variant" and "New variant" were buttons in the top bar that also changed the page. | **Five steps** (Variant → Condition & gene → Evidence → Criteria → Result) in a step bar under the top bar. `Workbench::step` is the one router; `go_to(step)` is the one way to move. Every step page uses the same frame (`focus_page`) with "Step N of 5", the page's question, Back to the step before and one "Continue to …". The mode buttons, the case bar, the Review progress panel (`guidance.rs`) and the duplicate actions were removed. |
| 2 | **The result was hidden during the review.** In the guided review the explanation gave way to progress text; on a narrow window it needed "Show explanation". | The class appeared only after the first counted criterion or after a click. | The explanation is beside the page on every step at a normal width; "Expand" opens the Result step. On a narrow window a strip under the step bar shows the class, the review status and "Open result". |
| 3 | **Surfaces were indistinct.** Canvas, panel, card and input fills were within about 2 % lightness of each other, so groups did not separate and inputs looked like cards. | Light background `#eeede9` against panel `#fbfaf7`, cards on the muted fill. | Light canvas `#e8e6e0`, dark `#0c0d0f`. A card is now the panel colour with a hairline edge (`look::card`); read-only source output is sunken (`look::sunken`); the muted fill is kept for chips and the open tab. |
| 4 | **Every button looked the same.** 50 outlined and 35 ghost buttons; 2–3 black primary buttons on one screen; Save always black. | The inventory of 131 button sites. | Three levels in `look.rs` (`primary_button`, `secondary_button`, `quiet_button`). One primary per page: the next step. Save, Open and Rules are secondary. |
| 5 | **Type was not systematic.** Eleven ad-hoc text sizes; the monospaced face used for headings and words ("Step 1 of 10 · Population", "Toward benign", timeline labels, Settings › Information). | 52 `text_sm`, 26 `text_xs`, 80 `design::caption` calls, mono in four files for words. | Seven roles (display, title, heading, body, label, caption, figure/code). Monospaced only for points, codes and ids. |
| 6 | **Spacing had no scale; alignment drifted; dead space.** Paddings of 6, 10, 14, 18 and 20 px side by side; the gene drawer's header had different padding from every other page; the start screen left the lower half empty in a tall window. | Screenshots a00–a15. | A 4 px grid named in `look::space` (4, 8, 12, 16, 24, 32). The start screen is centred and shows the five steps. |
| 7 | **Yellow was used for information.** "Condition set to … ClinGen rates the link …" and similar notes used the warning colours, so real blocks did not stand out. | The condition message after choosing a MONDO id. | Yellow is kept for blocking states (withheld class, failed lookup, the confirm bar, an undecided gene link). Done messages use the confirm pair; information is neutral. |

## Smaller fixes found on the way

- Leaving the evidence search dropped its MyVariant and VEP results. Leaving now only closes the observation editor; the searches stay for the case.
- The category chips under an empty explanation repeated the Criteria tabs; removed. The empty text says where to act: "A class appears when you apply one in step 4, Criteria."
- "New case" asks "Clear the whole case?" only when there is something to lose; an empty case returns to the start screen at once.
- An earlier lab's record stays open when moving between Evidence, Criteria and Result, and closes on the Variant and Condition pages, which always show today's case.
- The reports rail (Result step, reported variant, wide window) lost its duplicate "Clear case" and a note that pointed to the removed mode buttons.
- Light/Dark moved out of the top bar; it is in Settings › Appearance with the fonts and text size.
- The Evidence page listed the same labs twice (one list to open a record, one to investigate it). It now has one report picker: chips for up to four reports, a menu from five on, since a ClinVar import often brings ten or more labs.
- A ClinVar import made on the Evidence page showed no report until one was chosen. It now opens the newest report. A new lab record is opened the same way.
- A successful import was shown in the warning colour. It is now a green notice; the warning colour is kept for an import that found no records.
- An empty "Notes on this result" section with "No notes." is no longer drawn.
- A lab report's class badge had a second review-status pill beside it; the badge already sits under the page's pill.
- The ten guided questions said "Step N of 10" inside step 4 of 5. They now say "Question N of 10".

## Second review (2026-12-15)

An independent review (Codex, read-only) of the consolidated screens and code. Each finding was checked against the code before it was changed.

| Finding | Checked | What changed |
|---|---|---|
| Choosing a report to read also switched whose evidence the criteria edited | Confirmed: the report picker on Evidence opened the record | Reading never edits. "Reconstruct its criteria" opens the lab's record on Criteria; the header, the Criteria step line and the narrow strip name the lab; "Back to my assessment" returns. Opening a report leads to reconstruction first, since today's assessment may not be ready yet (owner's decision). |
| Imported reports could disappear | Confirmed: an opened case reset the chosen report, and an import kept the old mode, which hid the comparison | The Evidence page shows the latest report when none is chosen or the chosen one was deleted; an import that adds reports turns the comparison on. |
| The start screen promised "the criteria each lab used" | Confirmed: many submissions name no codes ("None identified") | "Read what each lab submitted"; a submission without codes says "No criterion codes found in this submission". |
| A tick could claim more than was decided | Confirmed: a condition alone ticked step 2; an import alone ticked step 3 | Step 2 needs the gene link decided (its line says "link undecided"); step 3 needs a kept observation. |
| The narrow strip lost context | Confirmed | It names whose evidence it is and shows a withheld class in the warning pair with its reason. |
| "Next step" was read aloud for a button showing "Review summary" | Confirmed | The name read aloud is the visible one. |
| The empty dial outweighed the evidence; the breakdown and "What would change it" started low | Confirmed on the Result step | The class and its breakdown sit together (side by side when wide, the evidence in the wider column), and the "What would change it" card and the VUS sentence that repeated other sections were removed (owner's decision: show both, more room for the evidence). |
| `investigate()` changed the step without `go_to` | Confirmed | It goes through `go_to`. |

Done after the review: kept observations under the matching guided question; named guided questions with written and drawn progress; a dial whose size follows the case (small and without its inner scale while nothing counts); the accepted variant forms on the empty Variant page. Not done yet: the step bar sets its own text sizes.

## For developers and agents

- One place decides the page: `view/steps.rs` (the `Step` type and the words the step bar shows, with unit tests) and `Workbench::go_to`.
- One place decides the look: `look.rs` helpers and the rules in `DESIGN.md`. A new panel needs no new sizes, colours or button styles.
- The window tests reach any step through the step bar (`step-<id>`, `step-next-<id>`, `step-back-<id>`), the same way a curator does.

## Not changed

- No clinical rule, score, class, withholding reason or review status. The `UNVERIFIED rules vX` pill stays in the top bar, beside every class.
- Element ids and accessible names that the Windows smoke script uses, except those of removed controls (listed in `scripts/gui-smoke.ps1`).
