// Compiles crates/wasm to WebAssembly and generates JS bindings in
// packages/engine-wasm/dist. Requires the Rust wasm32 target and a
// wasm-bindgen CLI matching the version locked in Cargo.lock.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(import.meta.dirname, "..");
const outDir = join(root, "packages", "engine-wasm", "dist");

const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: "inherit" });

const capture = (command, args) =>
  execFileSync(command, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

function lockedBindgenVersion() {
  const lock = readFileSync(join(root, "Cargo.lock"), "utf8").replace(/\r\n/g, "\n");
  const match = /name = "wasm-bindgen"\nversion = "([^"]+)"/.exec(lock);
  if (!match) throw new Error("wasm-bindgen is missing from Cargo.lock");
  return match[1];
}

function commandVersion(command) {
  try {
    return capture(command, ["--version"]).trim();
  } catch {
    return null;
  }
}

const expected = lockedBindgenVersion();
const installed = commandVersion("wasm-bindgen")?.split(" ").at(-1);
if (!installed) {
  throw new Error(`wasm-bindgen CLI not found. Install it with: cargo install wasm-bindgen-cli --version ${expected} --locked`);
}
if (installed !== expected) {
  throw new Error(`wasm-bindgen CLI ${installed} does not match the crate version ${expected}.`);
}

run("cargo", ["build", "--release", "--locked", "--target", "wasm32-unknown-unknown", "-p", "utofinance-wasm"]);

const { target_directory: targetDir } = JSON.parse(capture("cargo", ["metadata", "--format-version", "1", "--no-deps"]));
const wasmInput = join(targetDir, "wasm32-unknown-unknown", "release", "utofinance_wasm.wasm");

run("wasm-bindgen", ["--target", "web", "--remove-name-section", "--remove-producers-section", "--out-dir", outDir, "--out-name", "engine", wasmInput]);

const wasmOutput = join(outDir, "engine_bg.wasm");
if (commandVersion("wasm-opt")) {
  run("wasm-opt", ["-Oz", "--all-features", "-o", wasmOutput, wasmOutput]);
}

const bytes = statSync(wasmOutput).size;
const gzipped = gzipSync(readFileSync(wasmOutput)).length;
console.log(`engine_bg.wasm: ${(bytes / 1024).toFixed(1)} KiB (${(gzipped / 1024).toFixed(1)} KiB gzip)`);
