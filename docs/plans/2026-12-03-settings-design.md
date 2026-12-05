# Settings window

## Intent and decisions

Give curators one place to adjust readability and workspace layout and find app information. The user requested themes, fonts, spacing, layout and About, and chose a dedicated Settings window rather than a side panel. The controls and defaults below are proposed implementation decisions awaiting approval.

The existing Rust/GPUI interface remains the implementation. Current appearance remains the default. This is an extension of the current design, not a redesign of the workbench.

## Approaches

1. Dedicated Settings window (chosen): enough space for grouped controls and previews without replacing the evidence editor.
2. Side panel: easy to reach but competes with the evidence editor for space.

## Window and interaction

- A visible Settings button on both the welcome screen and workbench opens the window. Repeated activation focuses the existing Settings window.
- Four sections: Appearance, Layout, Help and About. The window scrolls at small sizes. Standard keyboard focus and Escape to close work throughout.
- Changes apply immediately, persist between runs and affect all open ClassiVAR windows. Closing does not undo them. No Apply button is needed.
- A preview shows words, criterion codes and numbers using the selected fonts, text size and spacing.
- Reset appearance restores theme, fonts, size, density, panel width and chart defaults. It never clears a case or review progress.
- A failed preference save displays a clear message in Settings; the current session retains the selection.

## Appearance

- Theme: Light or Dark. Keep the existing checked colour pairs. Automatic system theme and custom palettes are deferred.
- Interface font: Source Sans 3 (current default) or system interface font.
- Numbers and criterion codes: Original fonts preserves IBM Plex Mono for codes and JetBrains Mono on the dial. IBM Plex Mono and JetBrains Mono are also available as consistent choices across charts. All fonts are bundled.
- Text size: 100%, 115% or 130%, default 100%. Scale interface text, input text and line heights consistently; keep charts and controls readable without clipping. Preserve the existing minimum text size.
- The existing toolbar theme controls and chart controls remain usable and stay synchronized with Settings.

## Layout

- Spacing: Compact, Comfortable (current default), Spacious. Adjust shared panel padding, gaps and repeated row spacing. Keep keyboard focus rings and usable button sizes at every density.
- Evidence panel width: Narrow, Balanced (current default), Wide. Apply these to the evidence editor when it is shown; responsive layout still decides when panels must fold or scroll.
- Default chart: Dial, Column or Track. Synchronize with existing chart choices and use the saved choice for new windows.
- Keep existing adaptive layout and expand controls. Do not add arbitrary panel rearrangement or per-case layout preferences.

## Help

- Show the shortcuts already supported by the app. Do not advertise a shortcut until it is implemented and tested.
- Explain that preferences are stored locally, cases are saved explicitly, and external lookups send the query needed by the selected service.
- Provide the project and issue-report links using the repository address already declared in the package metadata. Do not collect or attach case data.

## About

- App name, purpose and version from package metadata.
- Research-use notice: not a clinical reporting system.
- Loaded rule identifier, version and actual review status from the workbench that opened Settings. Reopening Settings from another workbench updates this context and labels it as that window's rules.
- License information (MIT or Apache-2.0), bundled font credits and access to third-party notices using the existing distributed license resources.
- About does not replace the review-status and rule-version labels beside classifications.

## Architecture and boundaries

- Extend the existing preference file compatibly. Read and validate preference values once into a typed settings structure; unknown or missing values use documented defaults. Preserve unrelated keys when writing.
- Use shared application preference state so windows and controls cannot disagree. Case data and clinical rules remain separate from preferences.
- Add small modules for Settings state, window rendering and preference types as needed. Keep rendering functions under 50 lines and source files under 300 lines, excluding permitted test blocks.
- Replace affected hard-coded font and layout values with shared settings-aware values. Do not add controls that only change the preview.
- Exact GPUI APIs and numerical density/width values are left to implementation after inspecting their callers. Keep the present layout measurements for the default presets.

## Verification and delivery

1. Prototype the Settings screen using the existing HTML prototype starter before porting it to GPUI. Use real RYR1 CA024770 data where a case is needed. Check Light/Dark, 1240 by 900 and 960 by 600, empty and withheld results, and visible UNVERIFIED status.
2. Write failing tests for preference parsing, defaults, persistence and reset, then implement. Test that older preference files retain their theme and chart.
3. Test live updates across windows, toolbar synchronization, reopening Settings, contextual rule information and failure messages. Keyboard tests cover opening, changing controls and closing.
4. Draw the real window in headless tests with all text sizes and density presets at the two supported sizes. Check long labels, both themes, empty and withheld states and unchanged evidence after settings changes.
5. Run scripts/check.ps1. Report skipped tests explicitly. Run release checks if debug-only code changes.
6. Update ROADMAP.md and ARCHITECTURE.md; update prototype tokens and design descriptions where shared appearance values change.
7. Run the Windows mouse-and-keyboard smoke test only after the user confirms the machine is free, as AGENTS.md requires. Include the new Settings paths in that verification.

Success means every offered control changes its intended part of the real app, preferences survive restarting, keyboard access works, the required automated checks pass, and clinical results and case contents remain unchanged.

## Deferred

Custom colour editors, arbitrary system-font lists, custom keyboard bindings, autosave, reopening recent cases, automatic updates and configurable clinical rules are separate features. They are not prerequisites for useful appearance settings.
