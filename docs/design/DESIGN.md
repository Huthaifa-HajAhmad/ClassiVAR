# ClassiVAR design system

The rules every screen follows. If this file and the code disagree, fix one of them in the same change. The colour pairs and their tests are in `crates/classivar/src/design.rs`; the theme is `crates/classivar/assets/classivar-theme.json`; the type, space, surface and button helpers are in `crates/classivar/src/look.rs`. The HTML prototype of the layout is `docs/design/prototype/consolidated.html`.

Rewritten 2026-12-14 after the frontend audit (`docs/review/FRONTEND-AUDIT.md`).

## The one idea

A curator should always know three things without searching: **where they are in the case, what to do next, and what the evidence adds up to.** So the window has one path (the step bar), one page at a time on one shared frame, and the explanation always beside it. Chrome is quiet neutral ink on paper; **colour is kept for meaning**.

## The window

```
┌ title bar ─────────────────────────────────────────────────────────────┐
│ New case                     UNVERIFIED rules vX · Rules · Open · Save · Settings │  top bar
│ ① Variant │ ② Condition & gene │ ③ Evidence │ ④ Criteria │ ⑤ Result    │  step bar
│ ┌ page ──────────────────────────┐ ┌ explanation ─────────────────┐ │
│ │ Step 3 of 5 · Evidence          │ │ dial / column / track         │ │
│ │ What is known about this variant? │ class · points · UNVERIFIED   │ │
│ │ … body scrolls …                │ │ how the points add up, notes  │ │
│ │ ‹ Condition & gene    [Continue] │ │                               │ │
│ └─────────────────────────────────┘ └──────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

- **Steps** (`view/steps.rs`, drawn by `view/panels/step_bar.rs`): Variant → Condition & gene → Evidence → Criteria → Result. `Workbench::step` is the only thing that decides which page shows; `Workbench::go_to(step)` is the only way to change it. Each step shows one line of what it holds ("RYR1-related myopathy · RYR1 link undecided", "17 lab reports", "9 of 26 reviewed · 2 counted", "Pathogenic · +12"). A tick means the curator made the step's decision (a checked variant, a decided gene link, a kept observation, every criterion reviewed), never only that data arrived. The current step is drawn in ink.
- **Page** (`focus_page` in `view/panels/focus.rs`): a head (the step's kicker "Step N of 5 · Name" and the page's question as its title), a body that scrolls, and a foot: Back to the step before (quiet) at the left, and the one primary action ("Continue to …") at the right. Pages opened over a step (a criterion's "More", a strength guide, a helper, the gene sources, the primer, the review summary) use the same frame with Back at the top.
- **Explanation** (`results_panel`): beside the page on every step, so the class is never hidden. "Expand" opens the Result step, where it takes the whole row (with the reports rail when labs reported the variant and the window is wide). The class and "What it is made of" are read together (`class_with_breakdown`): side by side when the pane is 880 px or wider, with 60 % for the evidence; the breakdown right under the class when it is not. "What would change it" follows; nothing above it repeats it.
- **Whose evidence**: reading a lab's report never changes whose evidence is edited. "Reconstruct its criteria" opens the lab's record on the Criteria step; from then on the Criteria header ("Reconstructing Lab · year"), the Criteria step line ("Lab · N entered"), the explanation ("Earlier report · Lab · year") and the narrow strip name the lab, and "Back to my assessment" returns to today's evidence.
- **Narrow window** (under 1100 px at 100 % text): the step bar keeps the names but drops the lines; the page takes the full width and a strip under the step bar shows whose evidence it is, the class (or "Class withheld" in the warning pair with the reason), the review status and "Open result".
- **Start screen** (no case): the two ways in (Classify a variant; Question a lab's classification), the five steps as a list, and the empty instrument. Centred, so a tall window has no empty half.

## Type

Words use the interface font (Source Sans 3 or the system font, chosen in Settings). **Numbers, criterion codes and identifiers** use the monospaced face so they line up. Words, headings and labels never use the monospaced face.

| Role | Helper | Size / line | Used for |
|---|---|---|---|
| Display | `look::display()` | 34 / 40 semibold | the class name |
| Title | `look::title()` | 24 / 30 semibold | a page's question, a start-screen route |
| Heading | `look::heading()`, `look::section_head(t)` | 17 / 24 semibold | a section inside a page or the explanation |
| Body | `look::body()` | 15 / 22 | text meant to be read |
| Label | `look::eyebrow(t)` | 13 / 18 semibold, quiet ink | a field's name, the small label over a value or a section of a form |
| Caption | `look::caption(cx)` | 12 / 16, quiet ink | where a value came from, a date, a count |
| Figure | `look::figure(size)` | mono semibold | totals (26–28), codes on chips and blocks (11–12) |
| Code chip | `look::code(t)` | mono 12 on the chip fill | an id in running text (CA024770, MONDO:0100150) |

`SMALL_TEXT` (11 px) is the floor. Do not add a new `text_size(...)`; use a role.

## Space

A 4 px grid, named in `look::space`: XS 4, S 8, M 12, L 16, XL 24, XXL 32. In the browser app a text box, a button and a segmented control are 36 high, a small button 32, a chip 24, so that things on one line share their edges. Components take distances from the classes in `web/src/styles/layout.css`; `web/src/lib/spacingGrid.test.ts` refuses any other distance.

- Window margin 16; panels 16 apart.
- Page padding 24 across (scaled by the density setting), 12 above and 16 below; sections of a page 24 apart, separated by a hairline (`look::form_section`).
- Rows inside a section 12 apart; things on one line 8 apart; a label and its value 4 apart.
- No other numbers except a 1 px hairline.

## Surfaces

From back to front:

1. **Canvas**: theme `background`.
2. **Panel** (`look::panel`): theme `popover`, hairline border, soft shadow. Corner 14.
3. Inside a panel:
   - **Card** (`look::card`): the panel colour with a hairline edge. Use it for a group the user reads or acts on (a checked variant, a lab report, an observation). Corner 10.
   - **Sunken** (`look::sunken`): theme `secondary`, a shade below the panel. Use it for read-only output from a source.
   - **Chip fill**: theme `muted`. Only for chips, the track of a segmented control and the open tab. Never for a card or a text box, so these never look alike.

## Buttons

Three levels, from `look.rs`. Never call `.primary()` or `.outline()` directly.

| Level | Helper | Look | Used for |
|---|---|---|---|
| Primary | `look::primary_button(id, label)` | ink fill | **the one next step** on a page (Continue, Start, Apply in a guide). At most one per page. |
| Secondary | `look::secondary_button(id, label, cx)` | panel fill, control edge | other actions on the page (Check, Add observation, Find lab reports, Save) |
| Quiet | `look::quiet_button(id, label)` | no fill until hover | small moves: Back, Defer, Does not apply, Clear, More, Details, Change, Remove |

A one-of-several choice is a **segmented control** (`look::segmented` + `look::segment`). A long one-of-many list is a menu button with ▾: an earlier lab report is chosen from chips up to four reports and from a menu from five on (`report_picker::MENU_FROM`).

Every button keeps a stable id, a visible label, and `accessibility_label` when the label is a glyph or an abbreviation. The window tests and `scripts/gui-smoke.ps1` find controls by id and accessible name: renaming one means updating both.

## Colour: one job each

| Job | Colours | Used for | Never used for |
|---|---|---|---|
| A class | `class_fill` / `class_ink` (five classes, light and dark) | the class badge, the points scale | anything else |
| A direction | `direction_colour` (red for disease, blue against) with `direction_ink` | criterion codes, evidence blocks, chips in the history table | selection or links |
| A blocking state | `warning_fill` / `warning_ink` | a withheld class, a failed lookup, the confirm bar, a missing record class, an undecided gene link, and the dot of the `UNVERIFIED` pill (the review status must never look weaker) | information or good news |
| Something done | `confirm_fill` / `confirm_ink` | "Saved to …", "Condition set to …" | a warning |
| Chrome | theme tokens | everything else, including selection (ink) | meaning |

- Colour is never the only clue: every class has its words, every direction a sign, every warning its text.
- Pairs that carry meaning are checked at 4.5:1 in both themes (`design.rs` tests); the theme's own pairs in `theme.rs` tests.
- No raw `rgb(...)` in a view file. Chrome stays neutral: no blue, red or yellow tint in `accent`, `secondary` or `muted`.

## States

- **Instrument size**: the dial is small (`dial::EMPTY_ROOM`) while nothing counts and fills its room once a criterion does; below the size where its inner scale fits (`inner_scale_fits`) it shows only the class bands.
- **Empty**: "No class yet", the grey dial, and where to act ("Apply one in step 4, Criteria").
- **Withheld**: the reason in the warning pair; no class is invented.
- **Failed lookup**: says it failed, with Retry. Never "nothing found".
- **Selected or pressed**: ink fill or an ink edge, announced with `.toggled`.
- **Focus**: the theme `ring`, 3:1 against the page.

## Settings

A separate window: Appearance (Light / Dark, fonts, text size), Layout (spacing, panel width, the picture of the class), Help and About. Light and dark are chosen there, not in the top bar.
