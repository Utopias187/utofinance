import { APP_NAV } from "@/components/app/nav";

/** Every page is prerendered, so all of them can be cached when the worker installs. */
export const OFFLINE_PAGES: readonly string[] = ["/", ...APP_NAV.map((item) => item.href)];

const OFFLINE_FILES = ["/manifest.webmanifest", "/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png"];

export const CACHE_PREFIX = "utofinance-";

/**
 * Builds the service worker script. Installing it caches every page together
 * with the hashed scripts, styles and fonts that page HTML references, so the
 * installed app opens offline. Hashed `/_next/static` files never change and
 * are served from the cache first; pages and everything else go to the
 * network first and fall back to the cache. Each deployment gets its own
 * cache, and an update takes over only once every open window has closed, so
 * a running page never loses the files it was built with.
 */
export function serviceWorkerSource(version: string): string {
  return `const CACHE = ${JSON.stringify(CACHE_PREFIX + version)};
const PAGES = ${JSON.stringify(OFFLINE_PAGES)};
const FILES = ${JSON.stringify(OFFLINE_FILES)};
const STATIC_PREFIX = "/_next/static/";
const STATIC_URL = /\\/_next\\/static\\/[^"'\\s)\\\\]+/g;

async function precache() {
  const cache = await caches.open(CACHE);
  const files = new Set(FILES);
  await Promise.all(PAGES.map(async (page) => {
    const response = await fetch(page, { cache: "reload" });
    if (!response.ok) throw new Error("Could not cache " + page + ": " + response.status);
    await cache.put(page, response.clone());
    for (const match of (await response.text()).matchAll(STATIC_URL)) files.add(match[0]);
  }));
  await cache.addAll([...files]);
}

// Stores a copy without delaying the response; a full disk or an uncacheable response only skips the copy.
function store(cache, key, response) {
  if (response.status !== 200) return;
  cache.put(key, response.clone()).catch(() => undefined);
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  store(cache, request, response);
  return response;
}

async function networkFirst(request, key, fallbackKey) {
  const cache = await caches.open(CACHE);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cached = (await cache.match(key)) || (fallbackKey ? await cache.match(fallbackKey) : undefined);
    if (cached) return cached;
    throw error;
  }
  store(cache, key, response);
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(${JSON.stringify(CACHE_PREFIX)}) && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname === "/sw.js") return;
  if (url.pathname.startsWith(STATIC_PREFIX)) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, url.pathname, "/"));
  } else {
    event.respondWith(networkFirst(request, request));
  }
});

// The first page loads before the worker controls it; it reports what it fetched so that is cached too.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "cache-urls" || !Array.isArray(data.urls)) return;
  const urls = data.urls
    .filter((value) => typeof value === "string")
    .map((value) => new URL(value, self.location.origin))
    .filter((url) => url.origin === self.location.origin && url.pathname.startsWith(STATIC_PREFIX));
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(urls.map((url) =>
    cache.match(url.href).then((hit) => hit || cache.add(url.href)).catch(() => undefined),
  ))));
});
`;
}
