# Robustness checks

ClassiVAR reads four kinds of text it did not write: a saved case file, a rule
file, a variant as a person types it, and the answers of the public sources. These checks look for inputs that
crash the parser (a panic) or break the round trip (a saved case that does not
open again the same way). They also check whether the tests notice when the
scoring code is changed.

The replay is part of the merge gate (`ci.yml`). The long random runs and the
mutation run are not: they run twice a week and by hand from
`.github/workflows/robustness.yml`, on Linux.

## What is here

| Path | What it is |
| --- | --- |
| `fuzz/` | A standalone package, `classivar-fuzz`. It is not a member of the main workspace: its own `[workspace]` table makes it a separate root, with its own `fuzz/Cargo.lock`. The main `Cargo.toml` and `Cargo.lock` are not read or changed by it. |
| `fuzz/src/lib.rs` | Three entry points: `case_json`, `rule_toml` and `variant_notation`. Each returns whether the input was accepted. |
| `fuzz/fuzz_targets/` | The same three entry points as libFuzzer binaries (Linux and macOS only). |
| `fuzz/tests/replay.rs` | Stable-Rust replay: runs the seeds, then 2,000 / 300 / 5,000 random edits of them. Runs on Windows and Linux. |
| `crates/classivar-sources/src/damaged.rs` | Random edits of recorded source answers. One test per reader, part of `cargo test`. They are not libFuzzer targets, because the fuzz package would then have to build the network code. |
| `fuzz/corpus/` | Committed seeds: the RYR1 case from the two ClinGen expert panels in `view/real_case.rs` and nine variant texts. The rule file is not copied here; the replay and CI read the real `rules/acmg-amp-points.toml`. |
| `.github/workflows/robustness.yml` | Sunday and Wednesday (03:41 UTC) and manual runs: replay, libFuzzer, new random seeds, and the mutation run. |

## Commands

Windows, stable Rust (the root `rust-toolchain.toml` pins 1.98.1):

```powershell
cargo test --manifest-path fuzz/Cargo.toml --locked                 # replay tests
cargo check --manifest-path fuzz/Cargo.toml --locked --features libfuzzer --bins   # libFuzzer binaries compile
cargo clippy --manifest-path fuzz/Cargo.toml --all-targets --locked --features libfuzzer -- -D warnings
rustfmt --edition 2024 --check fuzz/src/lib.rs fuzz/tests/replay.rs fuzz/fuzz_targets/*.rs
```

Use `rustfmt` on the named files. `cargo fmt --all` in `fuzz/` also reaches the
path dependency `classivar-core`, so it would format main-crate files too.

Mutation run (Windows or Linux). `cargo-mutants` copies the tree into a temporary
folder, so the checkout is not changed:

```powershell
cargo binstall --locked cargo-mutants@27.1.0      # or: cargo install --locked cargo-mutants@27.1.0
cargo mutants -p classivar-core -j 4 --output <folder>                       # every scoring file
cargo mutants -p classivar-core --file crates/classivar-core/src/carry.rs --output <folder>   # one file
```

`.cargo/mutants.toml` lists the files and the few changes that cannot alter a result. Add a
test for a change that survives. Only exclude it when you can explain why no input shows it.

libFuzzer (Linux or macOS only; CI runs this, see below):

```bash
rustup toolchain install nightly-2026-12-10 --profile minimal
cargo install --locked cargo-fuzz --version 0.13.2
mkdir -p /tmp/cv-corpus/case_json && cp fuzz/corpus/case_json/* /tmp/cv-corpus/case_json/
RUSTUP_TOOLCHAIN=nightly-2026-12-10 cargo fuzz run --target x86_64-unknown-linux-gnu --features libfuzzer --fuzz-dir fuzz case_json /tmp/cv-corpus/case_json -- -max_total_time=300 -timeout=10
```

For `rule_toml`, also copy `rules/acmg-amp-points.toml` into the scratch folder
first. The scratch folder receives new inputs, so the committed seeds stay as they
are. Do not commit that folder without reading the new files.

`RUSTUP_TOOLCHAIN` is needed because the root `rust-toolchain.toml` pins stable,
and sanitizer flags need nightly.

## What CI does

- **replay**: `cargo test --manifest-path fuzz/Cargo.toml --locked` on the pinned stable toolchain.
- **libfuzzer** (one job per target, in parallel, after replay): fuzzes each target
  for `FUZZ_SECONDS` (300 by default; set `fuzz_seconds` when starting by hand). A
  crash is saved in `fuzz/artifacts/` and uploaded as an artifact. The inputs it found
  are kept in the GitHub cache for the next run. GitHub deletes a cache that nobody read
  for 7 days, so a schedule of once a week could lose them.
- **new-seeds**: the property tests and the damaged-answer tests with a new random seed.
  The damaged-answer tests and the "more evidence" property also run more rounds. To repeat a failure, set `CLASSIVAR_TEST_SEED` (and
  `CLASSIVAR_TEST_ROUNDS`) to the numbers in the log.
- **mutants** (eight parts, in parallel): runs `cargo-mutants` 27.1.0 on the files in
  `.cargo/mutants.toml`. A change that no test notices fails the job. The reports are
  uploaded as `mutants-report-<part>`.
- **report**: opens an issue when a scheduled run fails, or comments on the open one.

The fuzz step names the target `x86_64-unknown-linux-gnu`. The ready-made `cargo-fuzz`
otherwise picks the musl target, which is not installed and cannot build libFuzzer here.

Pins: actions are pinned to commit SHAs (`checkout` v7.0.1, `cache` v6.1.0,
`install-action` v2.91.5, `upload-artifact` v7.0.2). Tools are pinned to versions: `cargo-fuzz`
0.13.2, `cargo-mutants` 27.1.0, `libfuzzer-sys` 0.4.13, nightly `2026-12-10`.

## Reproducing a crash

1. Download the `fuzz-artifacts-<target>` artifact, or find the file in `fuzz/artifacts/<target>/` locally.
2. Run it through the same target: `cargo fuzz run --features libfuzzer --fuzz-dir fuzz <target> <crash-file>` (Linux).
3. Fix the parser. Add a normal unit test in the crate that owns the code, which
   fails before the fix and passes after it. Then copy the input into
   `fuzz/corpus/<target>/` with a short name, so the replay keeps it.

## Decision checks

The normal core test suite checks all 320 combinations of the five candidate classes and six Boolean inputs in `assess/result.rs`. The optional Linux workflow `decision-proof.yml` also runs Kani 0.68.0 against that same Rust function. Run `cargo kani setup` after installing `kani-verifier`, then `cargo kani -p classivar-core --lib --harness verify_decision`. The proof covers the final decision only.

## Scope

The replay runs independently of the main merge checks. The mutation run covers the files listed in `.cargo/mutants.toml` (scoring, carry-forward, next question, dates, conditions, report comparison and the population and rule-table readers), not the whole engine. Rerun the replay and rebuild the fuzz targets with `--locked` whenever a parser dependency changes. Never add patient records to the corpus or upload them as crash examples.
