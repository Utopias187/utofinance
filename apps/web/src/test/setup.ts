import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll } from "vitest";
import { loadEngine } from "@/lib/engine/engine";

const require = createRequire(import.meta.url);

/** Vitest runs in Node, so the WebAssembly module is handed over as bytes instead of fetched. */
beforeAll(async () => {
  const wasm = readFileSync(require.resolve("@utofinance/engine-wasm/engine_bg.wasm"));
  await loadEngine(wasm);
});
