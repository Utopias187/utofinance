import { expect, test } from "@playwright/test";

test("landing page explains the product and launches the app", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/UtoFinance/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Know where every paycheck goes, to the cent.");
  for (const section of ["Features", "Privacy and security", "How it works"]) {
    await expect(page.getByText(section, { exact: true }).first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Why Rust and WebAssembly?" }).click();
  await expect(page.getByText("Every calculation lives in one Rust crate")).toBeVisible();

  await page.getByRole("link", { name: "Launch app" }).first().click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("live preview runs the WebAssembly engine", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Rust + WebAssembly, running locally")).toBeVisible({ timeout: 15_000 });
  // 2,850.00 biweekly less 22% tax and 6% 401(k) is 2,052.00; 26 paychecks / 12 is 4,446.00 a month.
  await expect(page.getByText("$2,052.00")).toBeVisible();
  await expect(page.getByText("$4,446.00")).toBeVisible();
  await page.getByLabel("Gross per paycheck").fill("1000");
  await page.getByLabel("Paid").click();
  await page.getByRole("option", { name: "Weekly" }).click();
  // 1,000 less 28% is 720.00 a week; 52 / 12 of that is 3,120.00.
  await expect(page.getByText("$720.00")).toBeVisible();
  await expect(page.getByText("$3,120.00")).toBeVisible();
});

test("serves SEO files", async ({ request }) => {
  expect((await request.get("/robots.txt")).ok()).toBe(true);
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/dashboard");
  const og = await request.get("/opengraph-image");
  expect(og.headers()["content-type"]).toContain("image/png");
});
