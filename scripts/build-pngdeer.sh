#!/bin/sh
# Build only the single-thread half of upstream web/build.sh, at a pinned commit.
# Prerequisites: Rust stable + wasm32-unknown-unknown, wasm-bindgen-cli 0.2.129,
# and a wasm-capable clang/llvm-ar (LLVM_BIN). No nightly or threads feature.
set -eu
COMMIT=e7446d6e67d899fba2a0626338a9140ee33a436f
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BUILD_DIR=$(mktemp -d)
trap 'rm -rf "$BUILD_DIR"' EXIT HUP INT TERM
: "${LLVM_BIN:?Set LLVM_BIN to the directory containing clang and llvm-ar}"
[ "$(wasm-bindgen --version)" = 'wasm-bindgen 0.2.129' ] || { echo 'Requires wasm-bindgen 0.2.129' >&2; exit 1; }
git clone https://github.com/heydeer/slimdeer.git "$BUILD_DIR/source"
cd "$BUILD_DIR/source"
git checkout --detach "$COMMIT"
export CC_wasm32_unknown_unknown="$LLVM_BIN/clang"
export AR_wasm32_unknown_unknown="$LLVM_BIN/llvm-ar"
# Ignore inherited flags that could accidentally enable atomics/shared memory.
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS CFLAGS_wasm32_unknown_unknown
cargo build --release --locked --target wasm32-unknown-unknown -p pngdeer-wasm
mkdir -p "$ROOT/public/vendor/pngdeer/e7446d6e"
wasm-bindgen --target web --no-typescript --out-dir "$ROOT/public/vendor/pngdeer/e7446d6e" target/wasm32-unknown-unknown/release/pngdeer_wasm.wasm
cp LICENSE "$ROOT/public/vendor/pngdeer/LICENSE.txt"
cp web/THIRD_PARTY_LICENSES.txt "$ROOT/public/vendor/pngdeer/THIRD_PARTY_LICENSES.txt"
