import { describe, expect, it } from "vitest";
import {
  extraPaycheckMonths,
  incomeForMonth,
  monthlyIncomeBreakdown,
  paycheckBreakdown,
  totalMonthlyIncome,
} from "./income";
import { makeIncome } from "./test-utils";

const withDeductions = makeIncome({
  grossCents: 250_000,
  frequency: "biweekly",
  deductions: [
    { id: "fed", name: "Federal tax", kind: "tax", amount: { type: "percent", rateBps: 1_200 } },
    { id: "fica", name: "FICA", kind: "tax", amount: { type: "percent", rateBps: 765 } },
    { id: "401k", name: "401(k)", kind: "retirement", amount: { type: "percent", rateBps: 600 } },
    { id: "med", name: "Medical", kind: "insurance", amount: { type: "fixed", amountCents: 8_450 } },
  ],
});

describe("paycheck breakdown", () => {
  it("applies fixed and percentage payroll deductions", () => {
    const paycheck = paycheckBreakdown(withDeductions);
    expect(paycheck.deductions).toEqual({ tax: 30_000 + 19_125, retirement: 15_000, insurance: 8_450, other: 0 });
    expect(paycheck.totalDeductions).toBe(72_575);
    expect(paycheck.net).toBe(177_425);
  });

  it("keeps monthly components consistent with the net figure", () => {
    const monthly = monthlyIncomeBreakdown(withDeductions);
    expect(monthly.gross).toBe(541_667); // 2,500 x 26 / 12
    expect(monthly.gross - monthly.totalDeductions).toBe(monthly.net);
    expect(monthly.deductions.insurance).toBe(18_308); // 84.50 x 26 / 12
  });

  it("can produce negative net pay when deductions exceed gross", () => {
    const source = makeIncome({
      grossCents: 10_000,
      deductions: [{ id: "x", name: "Garnishment", kind: "other", amount: { type: "fixed", amountCents: 12_000 } }],
    });
    expect(paycheckBreakdown(source).net).toBe(-2_000);
  });
});

describe("multiple income sources", () => {
  it("sums monthly averages across sources", () => {
    const total = totalMonthlyIncome([
      makeIncome({ grossCents: 100_000, frequency: "weekly" }),
      makeIncome({ grossCents: 60_000, frequency: "semimonthly" }),
      makeIncome({ grossCents: 1_200_000, frequency: "annual" }),
      makeIncome({ grossCents: 50_000, frequency: "once" }),
    ]);
    expect(total.gross).toBe(433_333 + 120_000 + 100_000);
  });

  it("returns zeros when there is no income", () => {
    const total = totalMonthlyIncome([]);
    expect(total).toEqual({
      gross: 0,
      deductions: { tax: 0, retirement: 0, insurance: 0, other: 0 },
      totalDeductions: 0,
      net: 0,
    });
  });

  it("counts real paychecks in a calendar month", () => {
    const month = incomeForMonth(
      [
        makeIncome({ grossCents: 200_000, frequency: "biweekly", startDate: "2026-01-02" }),
        makeIncome({ grossCents: 50_000, frequency: "once", startDate: "2026-01-20" }),
      ],
      "2026-01",
    );
    expect(month.paychecks).toBe(4);
    expect(month.gross).toBe(650_000);
  });
});

describe("extra paycheck months", () => {
  it("finds biweekly months with three paychecks", () => {
    const extras = extraPaycheckMonths(makeIncome({ startDate: "2026-01-02" }), "2026-01", 12);
    expect(extras.map((extra) => extra.month)).toEqual(["2026-01", "2026-07"]);
    expect(extras[0]).toMatchObject({ paychecks: 3, extraNet: 200_000 });
  });

  it("finds weekly months with five paychecks", () => {
    const extras = extraPaycheckMonths(
      makeIncome({ frequency: "weekly", startDate: "2026-01-02" }),
      "2026-01",
      12,
    );
    expect(extras.map((extra) => extra.month)).toEqual(["2026-01", "2026-05", "2026-07", "2026-10"]);
  });

  it("ignores schedules with a fixed number of paychecks", () => {
    expect(extraPaycheckMonths(makeIncome({ frequency: "semimonthly" }), "2026-01")).toEqual([]);
    expect(extraPaycheckMonths(makeIncome({ frequency: "monthly" }), "2026-01")).toEqual([]);
  });
});
