import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { loadSampleData, savedIncomeCount, openEmptyApp, trackErrors } from "./helpers";

test("every page renders with sample data and no errors", async ({ page }) => {
  const errors = trackErrors(page);
  await loadSampleData(page);
  for (const [link, heading] of [
    ["Income", "Income"],
    ["Expenses", "Expenses"],
    ["Budget", "Budget"],
    ["Goals", "Goals"],
    ["Investments", "Investments"],
    ["Simulator", "Simulator"],
    ["Calendar", "Calendar"],
    ["Settings", "Settings"],
    ["Dashboard", "Dashboard"],
  ]) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("zero income and zero expenses show an empty plan", async ({ page }) => {
  await openEmptyApp(page);
  await expect(page.getByText("Start your plan")).toBeVisible();
  await expect(page.getByText("Take-home per month").locator("..")).toContainText("$0.00");
  await expect(page.getByText("Savings rate — of gross")).toBeVisible();
});

test("adds income with deductions and keeps it after a reload", async ({ page }) => {
  await openEmptyApp(page, "/income");
  await page.getByRole("button", { name: "Add income" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Acme payroll");
  await dialog.getByLabel("Gross pay per payment").fill("2,000");
  await dialog.getByRole("button", { name: "Add deduction" }).click();
  await dialog.getByLabel("Name").nth(1).fill("Taxes");
  await dialog.getByLabel("Percent").fill("20");
  // 2,000 less 20% is 1,600 per paycheck. Monthly parts are averaged separately so they add up:
  // 4,333.33 gross less 866.67 tax is 3,466.66.
  await expect(dialog.getByText("$1,600.00")).toBeVisible();
  await expect(dialog.getByText("$3,466.66")).toBeVisible();
  await dialog.getByRole("button", { name: "Add income" }).click();
  await expect(page.getByRole("heading", { name: "Acme payroll" })).toBeVisible();

  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Acme payroll" })).toBeVisible();
  await expect(page.getByText("Take-home per month").locator("..")).toContainText("$3,466.66");
});

test("form validation explains bad input", async ({ page }) => {
  await openEmptyApp(page, "/expenses");
  await page.getByRole("button", { name: "Add expense" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount").fill("12.345");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await expect(dialog.getByText("Name is required")).toBeVisible();
  await expect(dialog.getByText("Enter an amount like 1250.00")).toBeVisible();
  await expect(dialog.getByLabel("Amount")).toHaveAttribute("aria-invalid", "true");
});

test("one-time and recurring expenses roll up into monthly spending", async ({ page }) => {
  await openEmptyApp(page, "/expenses");
  const add = async (name: string, amount: string, repeats: string) => {
    await page.getByRole("button", { name: "Add expense" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByLabel("Amount").fill(amount);
    await dialog.getByLabel("Repeats").click();
    await page.getByRole("option", { name: repeats, exact: true }).click();
    await dialog.getByRole("button", { name: "Add expense" }).click();
    await expect(dialog).toBeHidden();
  };
  await add("Rent", "1500", "Monthly");
  await add("Car insurance", "600", "Quarterly");
  await add("Laptop", "1200", "One time");
  // 1,500 + 600 / 3; the one-time laptop is not a monthly cost.
  await expect(page.getByText("Spending per month").locator("..")).toContainText("$1,700.00");
});

test("negative cash flow is flagged", async ({ page }) => {
  await loadSampleData(page);
  await page.goto("/expenses");
  await page.getByRole("button", { name: "Add expense" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("New car");
  await dialog.getByLabel("Amount").fill("3000");
  await dialog.getByRole("button", { name: "Add expense" }).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByText("Shortfall")).toBeVisible();
});

test("budget limits can be edited inline", async ({ page }) => {
  await loadSampleData(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Budget" }).click();
  const limit = page.getByLabel("Monthly limit for Dining out");
  await limit.fill("1");
  await limit.press("Enter");
  await expect(page.getByRole("row", { name: /Dining out/ })).toContainText("Over");
});

test("exports a backup and imports it again", async ({ page }) => {
  await loadSampleData(page);
  await page.goto("/settings");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^utofinance-backup-\d{4}-\d{2}-\d{2}\.json$/);
  // Hand the bytes over directly: Chromium cannot reopen Playwright's temporary download file.
  const backup = { name: "backup.json", mimeType: "application/json", buffer: await readFile(await download.path()) };

  await page.getByRole("button", { name: "Erase everything" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Erase" }).click();
  await expect.poll(() => savedIncomeCount(page)).toBe(0);
  await page.goto("/income");
  await expect(page.getByText("No income yet")).toBeVisible();

  await page.goto("/settings");
  await page.getByRole("button", { name: "Import backup" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("alertdialog").getByRole("button", { name: "Choose file" }).click();
  await (await chooser).setFiles(backup);
  await expect(page.getByText("Backup imported")).toBeVisible();
  await expect.poll(() => savedIncomeCount(page)).toBeGreaterThan(0);
  await page.goto("/income");
  await expect(page.getByRole("heading", { name: "Salary — Northwind Labs" })).toBeVisible();
});

test("rejects a file that is not a backup", async ({ page }) => {
  await openEmptyApp(page, "/settings");
  await page.getByRole("button", { name: "Import backup" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("alertdialog").getByRole("button", { name: "Choose file" }).click();
  await (await chooser).setFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByText(/not a valid UtoFinance backup/)).toBeVisible();
});

test("simulator compares a scenario with the current plan", async ({ page }) => {
  await loadSampleData(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Simulator" }).click();
  await expect(page.getByRole("columnheader", { name: "Scenario" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Months below zero/ })).toBeVisible();
  await page.getByRole("button", { name: "Show table" }).click();
  await expect(page.getByRole("table").first()).toBeVisible();
});
