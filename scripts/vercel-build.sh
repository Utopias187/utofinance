#!/usr/bin/env bash
# Vercel's build image has no Rust toolchain: install a minimal one (the
# channel and wasm target come from rust-toolchain.toml), build the
# WebAssembly engine, then build the Next.js app.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$PATH"

if ! command -v rustup >/dev/null; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain none
fi
rustup toolchain install
bash scripts/install-wasm-bindgen.sh

node scripts/build-wasm.mjs
npm run build -w @utofinance/web
