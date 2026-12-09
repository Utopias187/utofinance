import { expect, test, type Page } from "@playwright/test";
import { loadSampleData } from "./helpers";

test.use({ serviceWorkers: "allow" });

/** Waits until the service worker has finished installing and controls the page. */
async function waitForOfflineReady(page: Page) {
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready;
    return navigator.serviceWorker.controller !== null;
  });
}

test("serves an installable web app manifest with working icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: "UtoFinance", start_url: "/dashboard", scope: "/", display: "standalone" });
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(true);
  for (const icon of manifest.icons as { src: string }[]) {
    const image = await request.get(icon.src);
    expect(image.ok(), icon.src).toBe(true);
    expect(image.headers()["content-type"]).toBe("image/png");
  }
});

test("serves the service worker as JavaScript", async ({ request }) => {
  const response = await request.get("/sw.js");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("javascript");
  expect(await response.text()).toContain('const CACHE = "utofinance-');
});

test("keeps working offline, including pages never opened", async ({ page, context }) => {
  test.setTimeout(90_000);
  await loadSampleData(page);
  await waitForOfflineReady(page);
  // Online navigation still works while the worker sits between the page and the network.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Income" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Income" })).toBeVisible();

  await context.setOffline(true);
  // Never visited in this browser, so it must come from what the worker cached on install.
  await page.goto("/budget");
  await expect(page.getByRole("heading", { level: 1, name: "Budget" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Dining out/ })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Goals" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Launch app" }).first()).toBeVisible();
  await context.setOffline(false);
});

test("settings explain how to install when the browser offers no prompt", async ({ page }) => {
  await page.goto("/settings");
  const card = page.getByRole("heading", { name: "Install the app" }).locator("xpath=ancestor::*[@data-slot='card'][1]");
  await expect(card).toContainText("Safari on iPhone or iPad");
  await expect(card).toContainText("works offline");
});
