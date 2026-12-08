import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loadSampleData } from "./helpers";

const ROUTES = ["/dashboard", "/income", "/expenses", "/budget", "/goals", "/investments", "/simulator", "/calendar", "/settings"];

async function audit(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
}

test("landing page has no serious accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Rust + WebAssembly, running locally")).toBeVisible({ timeout: 15_000 });
  expect(await audit(page)).toEqual([]);
});

for (const scheme of ["light", "dark"] as const) {
  test(`app pages have no serious accessibility violations (${scheme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await loadSampleData(page);
    for (const route of ROUTES) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await audit(page), route).toEqual([]);
    }
  });
}
