"use client";

import { useEffect } from "react";
import { startInstallTracking } from "@/lib/pwa/install-prompt";

async function registerServiceWorker() {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  // Files this first page fetched before the worker took over still need caching for offline use.
  const urls = performance.getEntriesByType("resource").map((entry) => entry.name);
  registration.active?.postMessage({ type: "cache-urls", urls });
}

/** Registers the offline service worker in production and starts tracking install prompts. */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    startInstallTracking();
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () =>
      registerServiceWorker().catch((error: unknown) => {
        console.warn("Offline support is unavailable:", error instanceof Error ? error.message : String(error));
      });
    // Caching every page for offline use waits until this page has finished loading.
    if (document.readyState === "complete") {
      void register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
