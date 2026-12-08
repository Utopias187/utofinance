#!/usr/bin/env bash
# Installs the prebuilt wasm-bindgen CLI whose version matches Cargo.lock.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(awk '/^name = "wasm-bindgen"$/ { getline; gsub(/version = |"/, ""); print; exit }' "$ROOT/Cargo.lock")"
BIN_DIR="${WASM_BINDGEN_BIN_DIR:-$HOME/.local/bin}"

if command -v wasm-bindgen >/dev/null && wasm-bindgen --version | grep -q " $VERSION$"; then
  exit 0
fi

ARCHIVE="wasm-bindgen-${VERSION}-x86_64-unknown-linux-musl"
TMP="$(mktemp -d)"
curl --proto '=https' --tlsv1.2 -sSfL \
  "https://github.com/wasm-bindgen/wasm-bindgen/releases/download/${VERSION}/${ARCHIVE}.tar.gz" | tar -xz -C "$TMP"
mkdir -p "$BIN_DIR"
mv "$TMP/$ARCHIVE/wasm-bindgen" "$BIN_DIR/wasm-bindgen"
rm -rf "$TMP"
echo "Installed wasm-bindgen $VERSION to $BIN_DIR"
