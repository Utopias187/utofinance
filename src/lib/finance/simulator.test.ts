import { describe, expect, it } from "vitest";
import { emptyScenario, simulate } from "./simulator";
import { makeData, makeExpense, makeGoal, makeIncome } from "./test-utils";

const data = makeData({
  incomes: [makeIncome({ grossCents: 500_000, frequency: "monthly", startDate: "2026-01-01" })],
  expenses: [makeExpense({ amountCents: 300_000, startDate: "2026-01-01" })],
  goals: [makeGoal({ monthlyContributionCents: 50_000, targetCents: 100_000_000 })],
  settings: { currency: "USD", startingBalanceCents: 100_000, weekStartsOn: 0 },
});

describe("simulate", () => {
  it("projects the baseline plan month by month", () => {
    const { points, summary } = simulate(data, null, "2026-01", 6);
    expect(points).toHaveLength(6);
    expect(points[0]).toMatchObject({ income: 500_000, expenses: 300_000, savings: 50_000, net: 150_000, cash: 250_000 });
    expect(summary.endingCash).toBe(100_000 + 6 * 150_000);
    expect(summary.totalSaved).toBe(300_000);
    expect(summary.negativeMonths).toBe(0);
  });

  it("applies percentage changes and new recurring costs", () => {
    const scenario = {
      ...emptyScenario("s"),
      incomeChangeBps: 1_000,
      expenseChangeBps: -500,
      extraMonthlyExpenseCents: 20_000,
      extraMonthlySavingsCents: 10_000,
    };
    const [first] = simulate(data, scenario, "2026-01", 1).points;
    expect(first.income).toBe(550_000);
    expect(first.expenses).toBe(285_000 + 20_000);
    expect(first.savings).toBe(60_000);
    expect(first.net).toBe(550_000 - 305_000 - 60_000);
  });

  it("models a loss of income and detects negative cash", () => {
    const scenario = { ...emptyScenario("s"), incomeInterruption: { startOffset: 1, months: 2 } };
    const { points, summary } = simulate(data, scenario, "2026-01", 6);
    expect(points.map((point) => point.income)).toEqual([500_000, 0, 0, 500_000, 500_000, 500_000]);
    expect(summary.firstNegativeMonth).toBe("2026-02");
    expect(summary.negativeMonths).toBe(4);
    expect(summary.lowestCash).toBe(250_000 - 2 * 350_000);
    expect(summary.lowestCashMonth).toBe("2026-03");
  });

  it("applies one-time events in their month", () => {
    const scenario = {
      ...emptyScenario("s"),
      events: [
        { id: "bonus", label: "Bonus", monthOffset: 2, amountCents: 400_000 },
        { id: "repair", label: "Roof", monthOffset: 2, amountCents: -150_000 },
      ],
    };
    const { points } = simulate(data, scenario, "2026-01", 4);
    expect(points[2].events).toBe(250_000);
    expect(points[3].cash - points[1].cash).toBe(2 * 150_000 + 250_000);
  });

  it("clamps the horizon to a sane range", () => {
    expect(simulate(data, null, "2026-01", 0).points).toHaveLength(1);
    expect(simulate(data, null, "2026-01", 1_000).points).toHaveLength(120);
  });

  it("handles an empty plan", () => {
    const { summary } = simulate(makeData(), null, "2026-01", 12);
    expect(summary).toMatchObject({ endingCash: 0, negativeMonths: 0, averageNet: 0 });
  });
});
