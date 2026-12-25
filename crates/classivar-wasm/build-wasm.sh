#!/usr/bin/env sh
# Builds crates/classivar-wasm to WebAssembly and generates web/src/pkg/.
# Usage: sh crates/classivar-wasm/build-wasm.sh [--debug]
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)"
CARGO_TOML="$SCRIPT_DIR/Cargo.toml"
OUT_DIR="$REPO_ROOT/web/src/pkg"

LOCK_FILE="$REPO_ROOT/Cargo.lock"
EXPECTED_VERSION=""
if [ -f "$LOCK_FILE" ]; then
    EXPECTED_VERSION="$(awk '/^name = "wasm-bindgen"$/{f=1;next} f && /^version = "/{gsub(/^version = "|"$/,"");print;exit}' "$LOCK_FILE")"
fi
if [ -z "$EXPECTED_VERSION" ]; then
    EXPECTED_VERSION="$(sed -n 's/^wasm-bindgen *= *"\([^"]*\)".*/\1/p' "$CARGO_TOML" | head -n 1)"
fi
if [ -z "$EXPECTED_VERSION" ]; then
    echo "Could not read wasm-bindgen version from $LOCK_FILE or $CARGO_TOML" >&2
    exit 1
fi

if ! command -v wasm-bindgen >/dev/null 2>&1; then
    echo "wasm-bindgen CLI not found. Install matching version: cargo install --locked wasm-bindgen-cli --version $EXPECTED_VERSION" >&2
    exit 1
fi

CLI_VERSION="$(wasm-bindgen --version | tr -d '\r')"
if [ "$CLI_VERSION" != "wasm-bindgen $EXPECTED_VERSION" ]; then
    echo "wasm-bindgen CLI mismatch: found '$CLI_VERSION', expected 'wasm-bindgen $EXPECTED_VERSION'." >&2
    exit 1
fi

if ! rustup target list --installed | grep -qx 'wasm32-unknown-unknown'; then
    echo "Missing Rust target wasm32-unknown-unknown. Install with: rustup target add wasm32-unknown-unknown" >&2
    exit 1
fi

PROFILE_DIR="release"
if [ "${1:-}" = "--debug" ]; then
    PROFILE_DIR="debug"
fi

cd "$REPO_ROOT"
if [ "$PROFILE_DIR" = "release" ]; then
    # Preserve the wasm target_features custom section for wasm-bindgen.
    cargo build --locked -p classivar-wasm --target wasm32-unknown-unknown --release --config 'profile.release.strip=false'
else
    cargo build --locked -p classivar-wasm --target wasm32-unknown-unknown
fi

WASM_PATH="${CARGO_TARGET_DIR:-$REPO_ROOT/target}/wasm32-unknown-unknown/$PROFILE_DIR/classivar_wasm.wasm"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"
wasm-bindgen --target web --out-dir "$OUT_DIR" --out-name classivar_wasm "$WASM_PATH"

for file in classivar_wasm.js classivar_wasm.d.ts classivar_wasm_bg.wasm; do
    if [ ! -f "$OUT_DIR/$file" ]; then
        echo "Expected generated artifact missing: $OUT_DIR/$file" >&2
        exit 1
    fi
done

echo "Generated web/src/pkg/ ($PROFILE_DIR)."
