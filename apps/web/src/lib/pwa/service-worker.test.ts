import { describe, expect, it, vi } from "vitest";
import { CACHE_PREFIX, OFFLINE_PAGES, serviceWorkerSource } from "./service-worker";

const ORIGIN = "https://utofinance.test";
const CHUNK = "/_next/static/immutable/chunks/app-1a2b.js";
const STYLE = "/_next/static/immutable/chunks/style-3c4d.css";

type Handler = (event: Record<string, unknown>) => void;

/** Runs the generated script against an in-memory Cache Storage and a scripted fetch. */
function startWorker(version: string, network: (url: string) => Response | Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (input: string | Request) => new URL(typeof input === "string" ? input : input.url, ORIGIN).href;
  let online = true;
  let full = false;
  const fetchMock = vi.fn(async (input: string | Request) => {
    if (!online) throw new TypeError("Failed to fetch");
    return network(keyOf(input));
  });
  const openStore = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name)!;
  };
  const caches = {
    async open(name: string) {
      const store = openStore(name);
      const cache = {
        async put(input: string | Request, response: Response) {
          if (full) throw new DOMException("Quota exceeded", "QuotaExceededError");
          store.set(keyOf(input), response);
        },
        async match(input: string | Request) {
          return store.get(keyOf(input))?.clone();
        },
        async add(input: string) {
          const response = await fetchMock(input);
          if (!response.ok) throw new TypeError(`Request failed: ${response.status}`);
          store.set(keyOf(input), response);
        },
        async addAll(inputs: string[]) {
          await Promise.all(inputs.map((input) => cache.add(input)));
        },
      };
      return cache;
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
  };
  const handlers = new Map<string, Handler>();
  const claim = vi.fn(async () => {});
  const self = { location: new URL(ORIGIN), clients: { claim }, addEventListener: (type: string, handler: Handler) => handlers.set(type, handler) };
  new Function("self", "caches", "fetch", serviceWorkerSource(version))(self, caches, fetchMock);

  const dispatch = async (type: string, extra: Record<string, unknown> = {}) => {
    const pending: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    handlers.get(type)?.({ ...extra, waitUntil: (p: Promise<unknown>) => pending.push(p), respondWith: (p: Promise<Response>) => (response = p) });
    await Promise.all(pending);
    return response;
  };
  const request = (path: string, init: { method?: string; mode?: string } = {}) => ({
    url: new URL(path, ORIGIN).href,
    method: init.method ?? "GET",
    mode: init.mode ?? "cors",
  });
  return {
    stores,
    claim,
    fetchMock,
    setOnline: (value: boolean) => (online = value),
    setStorageFull: (value: boolean) => (full = value),
    install: () => dispatch("install"),
    activate: () => dispatch("activate"),
    message: (data: unknown) => dispatch("message", { data }),
    fetch: (path: string, init?: { method?: string; mode?: string }) => dispatch("fetch", { request: request(path, init) }),
    cached: (path: string) => stores.get(CACHE_PREFIX + version)?.get(new URL(path, ORIGIN).href),
  };
}

const page = (body: string) => new Response(body, { status: 200, headers: { "Content-Type": "text/html" } });

function siteNetwork(url: string): Response {
  const { pathname } = new URL(url);
  if (OFFLINE_PAGES.includes(pathname)) {
    return page(`<link rel="stylesheet" href="${STYLE}"><script src="${CHUNK}" async></script><script>self.__next_f.push([1,"\\"${CHUNK}\\""])</script>`);
  }
  return new Response(`file ${pathname}`, { status: 200 });
}

describe("service worker script", () => {
  it("embeds the deployment version and every page", () => {
    const source = serviceWorkerSource("dpl_123");
    expect(source).toContain(`"${CACHE_PREFIX}dpl_123"`);
    expect(OFFLINE_PAGES).toEqual(["/", "/dashboard", "/income", "/expenses", "/budget", "/goals", "/investments", "/simulator", "/calendar", "/settings"]);
    for (const path of OFFLINE_PAGES) expect(source).toContain(`"${path}"`);
  });

  it("caches every page and the static files their HTML references on install", async () => {
    const worker = startWorker("v1", siteNetwork);
    await worker.install();
    for (const path of OFFLINE_PAGES) expect(worker.cached(path)).toBeDefined();
    expect(worker.cached(CHUNK)).toBeDefined();
    expect(worker.cached(STYLE)).toBeDefined();
    expect(worker.cached("/manifest.webmanifest")).toBeDefined();
    expect(worker.cached("/icons/icon-512.png")).toBeDefined();
  });

  it("fails the install when a page cannot be fetched, so a half-filled cache never takes over", async () => {
    const worker = startWorker("v1", (url) => (url.endsWith("/budget") ? new Response("down", { status: 503 }) : siteNetwork(url)));
    await expect(worker.install()).rejects.toThrow("Could not cache /budget: 503");
  });

  it("serves hashed static files from the cache without touching the network", async () => {
    const worker = startWorker("v1", siteNetwork);
    await worker.install();
    worker.fetchMock.mockClear();
    const response = await worker.fetch(CHUNK);
    expect(await response!.text()).toBe(`file ${CHUNK}`);
    expect(worker.fetchMock).not.toHaveBeenCalled();
  });

  it("fetches and stores a static file that is not cached yet", async () => {
    const worker = startWorker("v1", siteNetwork);
    const response = await worker.fetch("/_next/static/immutable/media/engine_bg.wasm");
    expect(response!.ok).toBe(true);
    expect(worker.cached("/_next/static/immutable/media/engine_bg.wasm")).toBeDefined();
  });

  it("loads pages from the network when online and from the cache when offline", async () => {
    const worker = startWorker("v1", siteNetwork);
    await worker.install();
    worker.setOnline(true);
    await worker.fetch("/budget", { mode: "navigate" });
    expect(worker.fetchMock).toHaveBeenLastCalledWith(expect.objectContaining({ url: `${ORIGIN}/budget` }));

    worker.setOnline(false);
    const offline = await worker.fetch("/budget?month=2026-12", { mode: "navigate" });
    expect(await offline!.text()).toContain(CHUNK);
  });

  it("falls back to the landing page for an unknown page while offline", async () => {
    const worker = startWorker("v1", siteNetwork);
    await worker.install();
    worker.setOnline(false);
    const response = await worker.fetch("/nowhere", { mode: "navigate" });
    expect(response).toBeDefined();
    expect(await response!.text()).toContain("<script");
  });

  it("rethrows when offline and nothing is cached", async () => {
    const worker = startWorker("v1", siteNetwork);
    worker.setOnline(false);
    await expect(worker.fetch("/manifest.webmanifest")).rejects.toThrow("Failed to fetch");
  });

  it("still returns the network response when storage is full", async () => {
    const worker = startWorker("v1", siteNetwork);
    worker.setStorageFull(true);
    const page = await worker.fetch("/budget", { mode: "navigate" });
    const chunk = await worker.fetch(CHUNK);
    expect(page!.ok).toBe(true);
    expect(await chunk!.text()).toBe(`file ${CHUNK}`);
    expect(worker.cached("/budget")).toBeUndefined();
  });

  it("does not cache partial content", async () => {
    const worker = startWorker("v1", () => new Response("part", { status: 206 }));
    const response = await worker.fetch("/icons/icon-512.png");
    expect(response!.status).toBe(206);
    expect(worker.cached("/icons/icon-512.png")).toBeUndefined();
  });

  it("does not cache failed responses", async () => {
    const worker = startWorker("v1", () => new Response("missing", { status: 404 }));
    const response = await worker.fetch("/opengraph-image");
    expect(response!.status).toBe(404);
    expect(worker.cached("/opengraph-image")).toBeUndefined();
  });

  it("leaves non-GET requests, other origins and the worker script to the browser", async () => {
    const worker = startWorker("v1", siteNetwork);
    expect(await worker.fetch("/dashboard", { method: "POST" })).toBeUndefined();
    expect(await worker.fetch("https://example.com/data.json")).toBeUndefined();
    expect(await worker.fetch("/sw.js")).toBeUndefined();
  });

  it("deletes caches from earlier deployments on activation and takes control", async () => {
    const older = startWorker("old", siteNetwork);
    await older.install();
    const worker = startWorker("new", siteNetwork);
    // Both workers share one Cache Storage in a real browser.
    for (const [name, store] of older.stores) worker.stores.set(name, store);
    worker.stores.set("someone-else", new Map());
    await worker.install();
    await worker.activate();
    expect([...worker.stores.keys()].sort()).toEqual(["someone-else", `${CACHE_PREFIX}new`]);
    expect(worker.claim).toHaveBeenCalledOnce();
  });

  it("caches static files reported by the first page and ignores anything else", async () => {
    const worker = startWorker("v1", siteNetwork);
    await worker.message({
      type: "cache-urls",
      urls: [`${ORIGIN}/_next/static/immutable/media/engine_bg.wasm`, "https://example.com/_next/static/x.js", `${ORIGIN}/dashboard`, 42],
    });
    expect(worker.cached("/_next/static/immutable/media/engine_bg.wasm")).toBeDefined();
    expect(worker.cached("/dashboard")).toBeUndefined();
    expect(worker.fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignores messages it does not understand and survives failed downloads", async () => {
    const worker = startWorker("v1", () => new Response("gone", { status: 404 }));
    await worker.message(null);
    await worker.message({ type: "other" });
    await worker.message({ type: "cache-urls", urls: "nope" });
    expect(worker.fetchMock).not.toHaveBeenCalled();
    await expect(worker.message({ type: "cache-urls", urls: [`${ORIGIN}/_next/static/missing.js`] })).resolves.toBeUndefined();
    expect(worker.cached("/_next/static/missing.js")).toBeUndefined();
  });
});
