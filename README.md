# ClassiVAR

ClassiVAR helps you examine a lab’s published interpretation or build your own assessment from a variant and condition. You choose which criteria apply. The app explains how the loaded rules combine them and why a result may be withheld.

**Status:** version 1.0.0 (`CHANGELOG.md`). The rules are a draft and marked UNVERIFIED. For research use only. Not a validated clinical reporting system.

**Install:** download the Windows installer or the macOS disk image from the [releases page](https://github.com/Huthaifa-HajAhmad/ClassiVAR/releases). How releases are built and signed: `docs/RELEASE.md`.

## Browser workbench

The [web development guide](web/README.md) explains how to run the account-free browser version locally. It uses the same Rust scoring engine as the desktop app. Save your work as a case file before closing the tab. Public lookups send the query through the ClassiVAR lookup service to the selected provider.

## Start a review in the development build

- **Review a variant.** Enter a coordinate or identifier, check the genome build and choose the condition. For a checked single-base substitution on a GRCh38 nuclear chromosome, you can request findings from MyVariant.info or Ensembl VEP. Keep an observation with its source, then review the relevant criteria. Defer a question to revisit it later.
- **Investigate a lab report.** Find the variant, import ClinVar submissions and inspect the lab’s explanation. Compare reports for the same condition to see which citations and criteria they mention. Published comments may describe only part of a lab’s reasoning.

Online lookups send the variant to the selected service. Saving an observation, importing a report or exploring a hypothetical change leaves your score unchanged. The review summary separates questions you reviewed from criteria that count.

See the [first-use walkthrough](docs/review/FIRST-USE.md) for two public examples.

## Development

The [contributor guide](docs/DEVELOPING.md) covers prerequisites, local checks and debugging. The Windows smoke test takes control of the keyboard and mouse. Run it only while the machine is free.

```
cargo run -p classivar          # run the app
scripts/check.ps1               # merge gate (scripts/check.sh on POSIX)
scripts/gui-smoke.ps1           # Windows: drive the real window, save screenshots
```

Read next: `AGENTS.md` (how to work here, especially for AI agents), `docs/DEVELOPING.md` (contributor guide), `docs/PRD.md` (what and why), `docs/MVP.md` (scope and milestones), `docs/ARCHITECTURE.md` (framework, folders, data flow), `docs/design/design-brief.md` (the design; still a draft), `docs/ROADMAP.md` (what is built, what is next), `docs/AUDIT-2026-11-04.md` (the audit as a snapshot of the baseline commit; `ROADMAP.md` tracks how each finding was handled).
Rules live in `rules/acmg-amp-points.toml`. They are built into the program; to try a corrected rule file without rebuilding, run `cargo run -p classivar -- --rules path/to/file.toml`.

CI (`.github/workflows/`) runs the same checks plus `cargo audit` on Windows and macOS (both blocking); the first fully green run was [42086149175](https://github.com/Huthaifa-HajAhmad/ClassiVAR/actions/runs/42086149175).

## Licence

Licensed under either of Apache License 2.0 (`LICENSE-APACHE`) or the MIT licence (`LICENSE-MIT`), at your option. The packages ClassiVAR is built with are listed in `THIRD-PARTY-NOTICES.md`, with their licence texts in `THIRD-PARTY-LICENSES.html` (regenerate both with `scripts/third-party-notices.ps1`).

The benchmark snapshot in `crates/classivar-core/tests/data/` is curated content from the Clinical Genome Resource (ClinGen, www.clinicalgenome.org), accessed 2026-11-21, released by ClinGen under CC0 1.0. See the README in that folder.
