#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node world3d/terrain.mjs
(
  cd world3d
  cargo build --locked --release --target wasm32-unknown-unknown "$@"
  wasm-bindgen --target web --out-dir pkg target/wasm32-unknown-unknown/release/exile3d.wasm
)
node world3d/check.mjs
node build.mjs
node world3d/pack.mjs
