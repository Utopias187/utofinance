import { describe, expect, test } from "vitest";
import { expense, income, plan } from "@/test/fixtures";
import { FinanceEngine } from "@/lib/engine/engine";
import { buildSampleData } from "./sample-data";
import { createBackup, csvCell, MAX_IMPORT_BYTES, parseBackup, toCsv } from "./transfer";

describe("JSON backups", () => {
  test("round-trip the whole plan", () => {
    const data = buildSampleData("2026-12-08");
    const text = JSON.stringify(createBackup(data, new Date("2026-12-08T12:00:00Z")));
    expect(parseBackup(text)).toEqual({ ok: true, data });
  });
  test("reject text that is not JSON", () => {
    expect(parseBackup("{nope")).toEqual({ ok: false, error: "The file is not valid JSON." });
  });
  test("reject other apps' files and invalid amounts", () => {
    const foreign = parseBackup(JSON.stringify({ app: "other", version: 1, exportedAt: "", data: plan() }));
    expect(foreign.ok).toBe(false);
    const bad = createBackup(plan({ incomes: [income({ grossCents: -5 })] }), new Date());
    const result = parseBackup(JSON.stringify(bad));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("incomes.0.grossCents");
  });
  test("reject oversized files before parsing", () => {
    expect(parseBackup(" ".repeat(MAX_IMPORT_BYTES + 1)).ok).toBe(false);
  });
});

describe("CSV export", () => {
  test("neutralizes spreadsheet formulas", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell(-5)).toBe("-5");
  });
  test("quotes cells with commas, quotes and newlines", () => {
    expect(csvCell('Rent, "main"')).toBe('"Rent, ""main"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });
  test("uses engine figures for monthly averages", () => {
    const data = plan({ incomes: [income()], expenses: [expense({ frequency: "annual", amountCents: 120_000 })] });
    const view = new FinanceEngine(data).view(data);
    const csv = toCsv(data, { incomes: view.incomeSummaries("2026-01-01"), expenses: view.expenseSummaries("2026-01-01") });
    const [header, pay, rent] = csv.split("\r\n");
    expect(header).toBe("type,name,category,frequency,amount,monthly_average,start_date,end_date");
    expect(pay).toBe("income,Pay,net pay,biweekly,2000.00,4333.33,2026-01-02,");
    expect(rent).toBe("expense,Rent,housing,annual,1200.00,100.00,2026-01-01,");
  });
});
