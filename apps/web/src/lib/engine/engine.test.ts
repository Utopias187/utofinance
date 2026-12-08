import { describe, expect, test } from "vitest";
import { expense, income, plan } from "@/test/fixtures";
import { buildSampleData } from "@/lib/store/sample-data";
import { financeDataSchema } from "@/lib/store/schema";
import { emptyData } from "@/lib/store/defaults";
import type { Scenario } from "@/lib/finance/types";
import { convertAmount, FinanceEngine, monthlyEquivalent, parseMoney, previewGoal, previewIncome } from "./engine";

const view = (data = plan()) => new FinanceEngine(data).view(data);

describe("parseMoney", () => {
  test.each([
    ["1,234.56", 123_456],
    ["$ 12", 1_200],
    ["0.5", 50],
    ["-5", -500],
    [".99", 99],
  ])("parses %s", (input, cents) => expect(parseMoney(input)).toBe(cents));

  test.each(["", "abc", "1.2.3", "12.345", "99999999999999"])("rejects %s", (input) => {
    expect(parseMoney(input)).toBeNull();
  });
});

describe("pay frequency conversions", () => {
  test("weekly pay is 52 payments a year", () => {
    expect(monthlyEquivalent(100_000, "weekly")).toBe(433_333);
  });
  test("biweekly pay is 26 payments a year", () => {
    expect(monthlyEquivalent(200_000, "biweekly")).toBe(433_333);
  });
  test("semimonthly pay is 24 payments a year", () => {
    expect(monthlyEquivalent(100_000, "semimonthly")).toBe(200_000);
  });
  test("monthly, quarterly and annual amounts", () => {
    expect(monthlyEquivalent(123_456, "monthly")).toBe(123_456);
    expect(monthlyEquivalent(30_000, "quarterly")).toBe(10_000);
    expect(monthlyEquivalent(1_200_000, "annual")).toBe(100_000);
  });
  test("rounds half away from zero", () => {
    // 1 cent a week is 52/12 = 4.333 cents a month; 3 cents is 13 exactly; 5 cents is 21.67.
    expect(monthlyEquivalent(1, "weekly")).toBe(4);
    expect(monthlyEquivalent(5, "weekly")).toBe(22);
  });
  test("converts between any two recurring frequencies", () => {
    expect(convertAmount(200_000, "biweekly", "weekly")).toBe(100_000);
    expect(convertAmount(100_000, "weekly", "semimonthly")).toBe(216_667);
    expect(convertAmount(6_000_000, "annual", "monthly")).toBe(500_000);
  });
  test("a one-time amount has no recurring equivalent", () => {
    expect(convertAmount(10_000, "once", "monthly")).toBeNull();
  });
});

describe("paychecks and deductions", () => {
  test("percentage deductions round per paycheck", () => {
    const preview = previewIncome(
      income({
        grossCents: 100_001,
        deductions: [
          { id: "fica", name: "FICA", kind: "tax", amount: { type: "percent", rateBps: 765 } },
          { id: "dental", name: "Dental", kind: "insurance", amount: { type: "fixed", amountCents: 5_000 } },
        ],
      }),
    );
    // 7.65% of 1,000.01 is 76.500765, which rounds to 76.50.
    expect(preview.paycheck.deductions.tax).toBe(7_650);
    expect(preview.paycheck.deductions.insurance).toBe(5_000);
    expect(preview.paycheck.net).toBe(100_001 - 7_650 - 5_000);
    expect(preview.monthly.net).toBe(preview.monthly.gross - preview.monthly.totalDeductions);
  });

  test("multiple incomes add up in the monthly plan", () => {
    const engine = view(plan({ incomes: [income(), income({ id: "side", frequency: "monthly", grossCents: 50_000 })] }));
    expect(engine.monthlyPlan().income.gross).toBe(433_333 + 50_000);
  });

  test("finds months with a third biweekly paycheck", () => {
    const engine = view(plan({ incomes: [income({ startDate: "2026-01-02" })] }));
    const extras = engine.extraPaychecks("2026-01", 12);
    expect(extras.map((x) => [x.month, x.paychecks])).toEqual([
      ["2026-01", 3],
      ["2026-07", 3],
    ]);
    expect(extras[0].extraNet).toBe(200_000);
  });
});

describe("cash flow", () => {
  test("an empty plan is all zeros", () => {
    const engine = view(emptyData());
    const monthly = engine.monthlyPlan();
    expect(monthly.income.net).toBe(0);
    expect(monthly.expenses.total).toBe(0);
    expect(monthly.freeCashFlow).toBe(0);
    expect(monthly.savingsRateBps).toBeNull();
    expect(engine.dashboard("2026-03-15", 3).insights).toEqual([{ kind: "empty" }]);
  });

  test("income without expenses leaves everything unassigned", () => {
    const engine = view(plan({ incomes: [income({ frequency: "monthly", grossCents: 300_000 })] }));
    expect(engine.monthlyPlan().freeCashFlow).toBe(300_000);
    expect(engine.dashboard("2026-03-15", 1).insights).toContainEqual({ kind: "unassigned", amount: 300_000 });
  });

  test("reports a shortfall when spending exceeds take-home pay", () => {
    const engine = view(plan({ incomes: [income({ frequency: "monthly", grossCents: 100_000 })], expenses: [expense()] }));
    expect(engine.monthlyPlan().freeCashFlow).toBe(-50_000);
    expect(engine.dashboard("2026-03-15", 1).insights).toContainEqual({ kind: "negativeCashFlow", shortfall: 50_000 });
  });

  test("a one-time expense lands only in its own month", () => {
    const engine = view(plan({ expenses: [expense({ frequency: "once", startDate: "2026-03-10", amountCents: 99_999 })] }));
    const months = engine.cashFlowRange("2026-01", 4).map((m) => m.expenses.total);
    expect(months).toEqual([0, 0, 99_999, 0]);
  });

  test("recurring expenses respect their end date", () => {
    const engine = view(plan({ expenses: [expense({ endDate: "2026-02-28" })] }));
    expect(engine.cashFlowRange("2026-01", 3).map((m) => m.expenses.total)).toEqual([150_000, 150_000, 0]);
  });

  test("the dashboard plan balances", () => {
    const data = buildSampleData("2026-12-08");
    const { plan: monthly } = view(data).dashboard("2026-12-08", 6);
    expect(monthly.freeCashFlow).toBe(
      monthly.income.net - monthly.expenses.total - monthly.goalContributions - monthly.cashInvesting,
    );
  });
});

describe("goals and investments", () => {
  test("months to reach a goal without interest", () => {
    const projection = previewGoal(
      { id: "g", name: "Trip", kind: "travel", targetCents: 120_000, savedCents: 0, monthlyContributionCents: 10_000, apyBps: 0 },
      "2026-01",
    );
    expect(projection.monthsToGoal).toBe(12);
    expect(projection.status).toBe("no-deadline");
  });

  test("required monthly contribution for a deadline", () => {
    const projection = previewGoal(
      { id: "g", name: "Trip", kind: "travel", targetCents: 120_000, savedCents: 0, monthlyContributionCents: 10_000, apyBps: 0, targetDate: "2026-07-01" },
      "2026-01",
    );
    expect(projection.monthsUntilDeadline).toBe(6);
    expect(projection.requiredMonthly).toBe(20_000);
    expect(projection.status).toBe("behind");
  });

  test("5% APY compounds to exactly 5% over a year", () => {
    const data = plan({
      goals: [{ id: "g", name: "Fund", kind: "other", targetCents: 10_000_000, savedCents: 1_000_000, monthlyContributionCents: 0, apyBps: 500 }],
    });
    const series = view(data).goalSeries("g", "2026-01", 12);
    expect(series.at(-1)?.balance).toBe(1_050_000);
  });

  test("employer match is added on top of contributions", () => {
    const data = plan({
      investments: [
        {
          id: "k",
          name: "401(k)",
          type: "401k",
          balanceCents: 0,
          monthlyContributionCents: 50_000,
          fundedBy: "paycheck",
          employerMatchBps: 5_000,
          expectedReturnBps: 0,
          allocation: { stocks: 100, bonds: 0, cash: 0 },
        },
      ],
    });
    const overview = view(data).investmentOverview(1);
    expect(overview.accounts[0].employerMatch).toBe(25_000);
    expect(overview.portfolio[1]).toMatchObject({ year: 1, balance: 900_000, contributions: 900_000, growth: 0 });
  });
});

describe("simulation", () => {
  const scenario: Scenario = {
    id: "s",
    name: "Layoff",
    horizonMonths: 6,
    incomeChangeBps: 0,
    expenseChangeBps: 0,
    extraMonthlyExpenseCents: 0,
    extraMonthlySavingsCents: 0,
    incomeInterruption: { startOffset: 1, months: 3 },
    events: [],
  };

  test("an income gap shows when cash goes negative", () => {
    const data = plan({ incomes: [income({ frequency: "monthly", grossCents: 300_000, startDate: "2026-01-01" })], expenses: [expense()] });
    const engine = view(data);
    const baseline = engine.simulate(null, "2026-01", 6);
    const layoff = engine.simulate(scenario, "2026-01", 6);
    expect(baseline.summary.negativeMonths).toBe(0);
    expect(baseline.summary.endingCash).toBe(6 * 150_000);
    expect(layoff.points.map((p) => p.cash)).toEqual([150_000, 0, -150_000, -300_000, -150_000, 0]);
    expect(layoff.summary).toMatchObject({ negativeMonths: 3, firstNegativeMonth: "2026-03", lowestCash: -300_000, lowestCashMonth: "2026-04" });
  });
});

describe("calendar and budget", () => {
  const data = plan({
    incomes: [income({ startDate: "2026-01-02" })],
    expenses: [expense({ startDate: "2026-01-05", autopay: true }), expense({ id: "dining", name: "Dining", category: "dining", essential: false, amountCents: 40_000 })],
    budgets: [
      { category: "housing", monthlyLimitCents: 150_000 },
      { category: "dining", monthlyLimitCents: 30_000 },
    ],
  });

  test("lists paydays and bills on their dates", () => {
    const events = view(data).calendarEvents("2026-01-01", "2026-01-31");
    expect(events.filter((e) => e.kind === "payday").map((e) => e.date)).toEqual(["2026-01-02", "2026-01-16", "2026-01-30"]);
    expect(events.find((e) => e.sourceId === "rent")).toMatchObject({ date: "2026-01-05", autopay: true, amountCents: 150_000 });
  });

  test("upcoming events stay inside the window", () => {
    const events = view(data).upcomingEvents("2026-01-03", 7);
    expect(events.every((e) => e.date >= "2026-01-03" && e.date <= "2026-01-10")).toBe(true);
    expect(events.map((e) => e.sourceId)).toContain("rent");
  });

  test("budget rows flag categories over their limit", () => {
    const report = view(data).budgetReport("2026-01");
    const status = Object.fromEntries(report.rows.map((r) => [r.category, r.status]));
    expect(status).toEqual({ housing: "near", dining: "over" });
    expect(report.totalLimit).toBe(180_000);
    expect(view(data).dashboard("2026-01-03", 1).insights).toContainEqual({ kind: "overBudget", categories: ["dining"] });
  });

  test("income and expense summaries include the next date", () => {
    const engine = view(data);
    expect(engine.incomeSummaries("2026-01-03")[0]).toMatchObject({ id: "pay", nextPayday: "2026-01-16" });
    expect(engine.expenseSummaries("2026-01-03")[0]).toMatchObject({ id: "rent", monthly: 150_000, nextDue: "2026-01-05" });
  });
});

describe("FinanceEngine", () => {
  test("each view answers for its own version of the plan", () => {
    const small = plan({ incomes: [income({ frequency: "monthly", grossCents: 100_000 })] });
    const large = plan({ incomes: [income({ frequency: "monthly", grossCents: 900_000 })] });
    const engine = new FinanceEngine(small);
    const first = engine.view(small);
    const second = engine.view(large);
    expect(second.monthlyPlan().income.gross).toBe(900_000);
    expect(first.monthlyPlan().income.gross).toBe(100_000);
    engine.dispose();
  });

  test("rejects amounts that are not whole cents", () => {
    expect(() => new FinanceEngine(plan({ incomes: [income({ grossCents: 10.5 })] }))).toThrow();
  });

  test("sample data passes both the TypeScript schema and the Rust model", () => {
    const data = buildSampleData("2026-12-08");
    expect(financeDataSchema.safeParse(data).success).toBe(true);
    expect(() => view(data).dashboard("2026-12-08", 6)).not.toThrow();
  });
});
