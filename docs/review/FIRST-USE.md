# First use of ClassiVAR

Use a clean case and public records. The two tasks below are for an observer to present separately. Give the participant the goal and the public identifier. Let them choose their route. Tell them that external searches send the variant to a public database. No session recording or patient data is needed.

## Task 1 · Start from a coordinate

You have `19-38500636-C-T` on GRCh38, for RYR1-related myopathy. Find a population observation, keep it with the source, and leave a question open for later. How do you know what has counted toward a classification?

## Task 2 · Investigate a reported interpretation

Start a separate case for `VCV000017677`. Find a laboratory’s explanation and compare it with another report for the same condition. Can you tell which papers they both list? Keep one statement from a lab without endorsing it. What would you still need to check before using it?

## Observer notes

Record the build, window size, task, first action, first pause, expected outcome, actual outcome, recovery and any help given. Ask for the participant’s own words. A service outage and a hard-to-find control need separate follow-up. Avoid naming a button until the participant asks for help. Do not tell the participant which evidence to apply.

| Check | Evidence of success |
| --- | --- |
| Identity | The participant can identify the build and distinguish a checked result from an edited input. |
| Provenance | They can find the source and distinguish a recorded observation, verification and a scoring decision. |
| Coverage | They can explain why zero observed copies, missing coverage and a lookup failure differ. |
| Comparison | They can distinguish a shared paper from independent observations and recognize unknown report coverage. |
| Uncertainty | They can defer a decision, return to it and explain what remains unresolved. |
| Sensitivity | If evidence has been chosen, they can tell a hypothetical change from the saved result. |

After each task, ask which part was hardest to interpret and what they would expect to see next. Mark each check as unaided, assisted, blocked or not observed. Preserve the first attempt separately from the retest. Reproduce each usability problem in the smallest window test that captures it, fix it, then ask the participant to try the same goal again.

## Automated coverage

Run `cargo test --locked -p classivar --bin classivar journeys`. These window tests exercise the controls and replay public data in place of network responses. They cannot establish that a person understands the screen. Run the separate live tests for service availability.

## First walkthrough · 2026-12-14

The participant inspected the first two or three screens. They reported unused space at entry and difficulty identifying the next action after choosing a route. Neither task has a confirmed completion.

### Where to resume

Start Task 1 with the updated build. Ask the participant to identify the matched variant and genome build in their own words. Record the first hesitation before offering help. Continue through saving a source, deferring a question and explaining the score. Start Task 2 in a separate case.

| Checkpoint | Participant review |
| --- | --- |
| Initial route and first screens | Inspected on the earlier layout |
| Confirm the variant and genome build on the revised layout | Pending |
| Keep a population finding and identify the source | Pending |
| Defer and revisit a question, then explain what counted | Pending |
| Compare two reports and retain a lab statement | Pending |
