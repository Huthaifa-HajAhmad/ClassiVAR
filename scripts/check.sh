#!/usr/bin/env sh
# Runs every check the project requires before a merge. Exits on the first failure.
set -eu

cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cargo build --workspace --locked
python3 -B -m unittest discover -s scripts -p 'test_*.py'
python3 scripts/check_quality.py
echo "All checks passed."
