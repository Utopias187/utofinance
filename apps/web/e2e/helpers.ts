import { expect, type Page } from "@playwright/test";

/** Opens the app with an empty plan and waits for the engine and storage to be ready. */
export async function openEmptyApp(page: Page, path = "/dashboard") {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

export async function loadSampleData(page: Page) {
  await openEmptyApp(page);
  await page.getByRole("button", { name: "Load sample data" }).click();
  await expect(page.getByText("Take-home per month")).toBeVisible();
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
