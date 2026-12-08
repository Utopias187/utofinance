import { describe, expect, it } from "vitest";
import { budgetRows, cashFlowForMonth, fiftyThirtyTwenty, monthlyPlan } from "./cashflow";
import { averageMonthlyCost, categoryShares, costInMonth, summarizeExpenses } from "./expenses";
import { makeAccount, makeData, makeExpense, makeGoal, makeIncome } from "./test-utils";

const salary = makeIncome({
  grossCents: 300_000,
  frequency: "semimonthly",
  deductions: [
    { id: "tax", name: "Tax", kind: "tax", amount: { type: "percent", rateBps: 2_000 } },
    { id: "ret", name: "401(k)", kind: "retirement", amount: { type: "fixed", amountCents: 20_000 } },
  ],
});
const rent = makeExpense({ amountCents: 180_000 });
const streaming = makeExpense({
  name: "Streaming",
  amountCents: 1_599,
  category: "subscriptions",
  essential: false,
});
const carInsurance = makeExpense({
  name: "Car insurance",
  amountCents: 90_000,
  category: "insurance",
  frequency: "annual",
  startDate: "2026-03-10",
});
const laptop = makeExpense({
  name: "Laptop",
  amountCents: 120_000,
  category: "other",
  frequency: "once",
  startDate: "2026-04-02",
  essential: false,
});

describe("expenses", () => {
  const expenses = [rent, streaming, carInsurance, laptop];

  it("averages recurring expenses and excludes one-time costs", () => {
    const totals = summarizeExpenses(expenses, averageMonthlyCost);
    expect(totals.total).toBe(180_000 + 1_599 + 7_500);
    expect(totals.essential).toBe(187_500);
    expect(totals.discretionary).toBe(1_599);
  });

  it("places annual and one-time costs in their actual month", () => {
    expect(summarizeExpenses(expenses, costInMonth("2026-03")).total).toBe(180_000 + 1_599 + 90_000);
    expect(summarizeExpenses(expenses, costInMonth("2026-04")).total).toBe(180_000 + 1_599 + 120_000);
    expect(summarizeExpenses(expenses, costInMonth("2026-05")).total).toBe(181_599);
  });

  it("ranks categories by amount", () => {
    const shares = categoryShares(summarizeExpenses(expenses, averageMonthlyCost));
    expect(shares.map((share) => share.category)).toEqual(["housing", "insurance", "subscriptions"]);
  });
});

describe("monthly plan", () => {
  it("computes free cash flow and the savings rate", () => {
    const plan = monthlyPlan({
      incomes: [salary],
      expenses: [rent, streaming],
      goals: [makeGoal({ monthlyContributionCents: 50_000 })],
      investments: [
        makeAccount({ monthlyContributionCents: 25_000, fundedBy: "cash" }),
        makeAccount({ monthlyContributionCents: 40_000, fundedBy: "paycheck", employerMatchBps: 5_000 }),
      ],
    });
    // Gross 6,000; tax 1,200; 401(k) 400; net 4,400.
    expect(plan.income.net).toBe(440_000);
    expect(plan.goalContributions).toBe(50_000);
    expect(plan.cashInvesting).toBe(25_000);
    expect(plan.employerMatch).toBe(20_000);
    expect(plan.freeCashFlow).toBe(440_000 - 181_599 - 50_000 - 25_000);
    expect(plan.totalSavings).toBe(50_000 + 25_000 + 40_000);
    expect(plan.savingsRateBps).toBe(1_917);
  });

  it("stops counting contributions to funded goals", () => {
    const plan = monthlyPlan({
      incomes: [],
      expenses: [],
      goals: [makeGoal({ savedCents: 1_000_000, targetCents: 1_000_000 })],
      investments: [],
    });
    expect(plan.goalContributions).toBe(0);
  });

  it("reports negative cash flow when spending exceeds income", () => {
    const plan = monthlyPlan({
      incomes: [makeIncome({ grossCents: 100_000, frequency: "monthly" })],
      expenses: [rent],
      goals: [],
      investments: [],
    });
    expect(plan.freeCashFlow).toBe(-80_000);
  });

  it("handles zero income and zero expenses", () => {
    const plan = monthlyPlan({ incomes: [], expenses: [], goals: [], investments: [] });
    expect(plan.freeCashFlow).toBe(0);
    expect(plan.savingsRateBps).toBeNull();
    const rule = fiftyThirtyTwenty(plan);
    expect(rule.base).toBe(0);
    expect(rule.needs.actualBps).toBeNull();
  });

  it("splits spending into the 50/30/20 buckets that add up to the base", () => {
    const plan = monthlyPlan({ incomes: [salary], expenses: [rent, streaming], goals: [], investments: [] });
    const rule = fiftyThirtyTwenty(plan);
    expect(rule.base).toBe(480_000);
    expect(rule.needs.target).toBe(240_000);
    expect(rule.needs.actual + rule.wants.actual + rule.savings.actual + rule.unassigned).toBe(rule.base);
  });
});

describe("calendar month cash flow", () => {
  it("captures a three-paycheck month", () => {
    const data = makeData({
      incomes: [makeIncome({ grossCents: 200_000, startDate: "2026-01-02" })],
      expenses: [rent],
    });
    expect(cashFlowForMonth(data, "2026-01").net).toBe(600_000 - 180_000);
    expect(cashFlowForMonth(data, "2026-02").net).toBe(400_000 - 180_000);
  });
});

describe("budget rows", () => {
  it("classifies categories against their limits", () => {
    const rows = budgetRows(
      [
        { category: "housing", monthlyLimitCents: 200_000 },
        { category: "dining", monthlyLimitCents: 30_000 },
        { category: "subscriptions", monthlyLimitCents: 1_000 },
        { category: "travel", monthlyLimitCents: 0 },
      ],
      { housing: 180_000, dining: 28_000, subscriptions: 1_599, other: 5_000 },
    );
    const byCategory = Object.fromEntries(rows.map((row) => [row.category, row]));
    expect(byCategory.housing).toMatchObject({ status: "near", remaining: 20_000, usedBps: 9_000 });
    expect(byCategory.dining).toMatchObject({ status: "near" });
    expect(byCategory.subscriptions).toMatchObject({ status: "over", remaining: -599 });
    expect(byCategory.other).toMatchObject({ status: "unbudgeted", limit: null });
    expect(byCategory.travel).toMatchObject({ status: "under", usedBps: 0 });
  });
});
