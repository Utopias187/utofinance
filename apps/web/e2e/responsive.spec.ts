import { expect, test } from "@playwright/test";
import { loadSampleData } from "./helpers";

test("mobile navigation and layout", async ({ page }) => {
  await loadSampleData(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Goals" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Goals" })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("landing page fits a phone screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Launch app" }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
