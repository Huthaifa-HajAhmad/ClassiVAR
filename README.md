# ClassiVAR

ClassiVAR helps you examine a lab’s published interpretation or build your own assessment from a variant and condition. You choose which criteria apply. The app explains how the loaded rules combine them and why a result may be withheld.

**Status:** in development. The rules are a draft and marked UNVERIFIED: no qualified person has signed them off. For research use only. Not a validated clinical reporting system.

There are two apps on one Rust engine:

- **The browser app** is the main product. It needs no account. Your case stays in the browser; only a lookup you start sends a variant or gene name to the lookup service.
- **The desktop app** for Windows and macOS still has a few features the browser does not have yet. The [roadmap](docs/ROADMAP.md) lists them.

Nothing is published yet: there is no public website and no installer to download. Run either app from this repository.

## Run the browser app

The [browser guide](web/README.md) lists the tools to install once. Then:

```powershell
powershell -ExecutionPolicy Bypass -File crates/classivar-wasm/build-wasm.ps1   # the engine for the browser
npm --prefix web ci
cargo run --locked -p classivar-api        # lookup service; leave it running
npm --prefix web run dev                   # second terminal, opens on port 5173
```

Save your work as a case file before you close the tab. The desktop app opens the same file.

## What you can do

- **Review a variant.** Enter a coordinate or identifier, check the genome build and choose the condition. For a single-base change on GRCh38, or an insertion, deletion or duplication of at most 49 bases, the app can ask public sources: gnomAD, Ensembl VEP and, for single-base changes, ProtVar. Keep an observation with its source, then review the criteria it bears on. Defer a question to come back to it later.
- **Investigate a lab report.** Find the variant, import ClinVar submissions and read the lab's explanation. Compare reports for the same condition. Published comments may describe only part of a lab's reasoning.

Online lookups send the variant to the selected service. Saving an observation, importing a report or exploring a hypothetical change leaves your score unchanged. The review summary separates questions you reviewed from criteria that count.

See the [first-use walkthrough](docs/review/FIRST-USE.md) for two public examples.

## Development

The [contributor guide](docs/DEVELOPING.md) covers prerequisites, local checks and debugging. The Windows smoke test takes control of the keyboard and mouse. Run it only while the machine is free.

```
cargo run -p classivar          # run the desktop app
scripts/check.ps1               # merge gate (scripts/check.sh on POSIX)
scripts/gui-smoke.ps1           # Windows: drive the real window, save screenshots
```

Read next:

| File | What it answers |
|---|---|
| `docs/ROADMAP.md` | What is true today and what comes next |
| `docs/ARCHITECTURE.md` | How the code is built and where things are |
| `docs/DEVELOPING.md` | How to build, test and change it |
| `AGENTS.md` | The rules every change follows, also for AI agents |
| `docs/PRD.md`, `docs/MVP.md` | Why the product exists and what is in scope |
| `docs/RELEASE.md` | How releases will be built and signed |

Rules live in `rules/acmg-amp-points.toml`. They are built into the program; to try a corrected rule file without rebuilding, run `cargo run -p classivar -- --rules path/to/file.toml`.

CI (`.github/workflows/`) runs the same checks on Windows and macOS, the browser tests, and `cargo audit`. All of them must pass before a merge.

## Licence

Licensed under either of Apache License 2.0 (`LICENSE-APACHE`) or the MIT licence (`LICENSE-MIT`), at your option. The packages ClassiVAR is built with are listed in `THIRD-PARTY-NOTICES.md`, with their licence texts in `THIRD-PARTY-LICENSES.html` (regenerate both with `scripts/third-party-notices.ps1`).

The benchmark snapshot in `crates/classivar-core/tests/data/` is curated content from the Clinical Genome Resource (ClinGen, www.clinicalgenome.org), accessed 2026-11-21, released by ClinGen under CC0 1.0. See the README in that folder.
