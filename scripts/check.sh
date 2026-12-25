#!/usr/bin/env sh
# Runs every check the project requires before a merge. Exits on the first failure.
set -eu

cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo clippy --locked -p classivar-api -p classivar-sources --features recorded --all-targets -- -D warnings
cargo test --workspace --locked
cargo build --workspace --locked
python3 -B -m unittest discover -s scripts -p 'test_*.py'
python3 scripts/check_quality.py
python3 -B scripts/check_repo.py
rustfmt --edition 2024 --check fuzz/src/lib.rs fuzz/tests/replay.rs fuzz/fuzz_targets/*.rs
cargo clippy --manifest-path fuzz/Cargo.toml --all-targets --locked --features libfuzzer -- -D warnings
cargo test --manifest-path fuzz/Cargo.toml --locked
sh crates/classivar-wasm/build-wasm.sh
node crates/classivar-wasm/tests/verify-wasm.mjs
npm --prefix web run lint
npm --prefix web run unused
npm --prefix web run size
npm --prefix web test
npm --prefix web run build
npm --prefix web audit --omit=dev

# These need tools that are not on every computer. CI always runs them.
skipped=0
skip() {
    echo "SKIPPED: $1"
    skipped=$((skipped + 1))
}
if command -v cargo-audit >/dev/null 2>&1; then
    cargo audit
    cargo audit --file fuzz/Cargo.lock
else
    skip "cargo audit (cargo-audit is not installed)"
fi
if command -v cargo-machete >/dev/null 2>&1; then
    cargo machete crates
else
    skip "cargo machete (cargo-machete is not installed)"
fi
if python3 -c "import importlib.util, sys; sys.exit(importlib.util.find_spec('playwright') is None)"; then
    python3 -B web/tests/e2e/run.py
else
    skip "browser tests (Playwright for Python is not installed)"
fi

if [ "$skipped" -gt 0 ]; then echo "Checks passed, $skipped skipped."; else echo "All checks passed."; fi
