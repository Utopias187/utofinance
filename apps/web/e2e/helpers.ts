import { expect, type Page } from "@playwright/test";

/** Opens the app with an empty plan and waits for the engine and storage to be ready. */
export async function openEmptyApp(page: Page, path = "/dashboard") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/**
 * Number of incomes in the plan saved to IndexedDB, or -1 when nothing is
 * saved. Tests poll this before a full page load, which would otherwise race
 * the write and could read the previous copy.
 */
export function savedIncomeCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open("utofinance");
        // Never create the database here: the app must do that with its own schema.
        open.onupgradeneeded = () => open.transaction?.abort();
        open.onerror = () => resolve(-1);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains("plan")) {
            db.close();
            resolve(-1);
            return;
          }
          const get = db.transaction("plan").objectStore("plan").get("current");
          get.onsuccess = () => {
            db.close();
            resolve(get.result?.data?.incomes?.length ?? -1);
          };
          get.onerror = () => {
            db.close();
            reject(get.error);
          };
        };
      }),
  );
}

export async function loadSampleData(page: Page) {
  await openEmptyApp(page);
  await page.getByRole("button", { name: "Load sample data" }).click();
  await expect(page.getByText("Take-home per month")).toBeVisible();
  await expect.poll(() => savedIncomeCount(page)).toBeGreaterThan(0);
}

/** Collects uncaught page errors and console errors for a test. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}
