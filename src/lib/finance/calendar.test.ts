import { describe, expect, it } from "vitest";
import { calendarEvents, monthGrid, upcomingEvents } from "./calendar";
import { monthlyPlan } from "./cashflow";
import { buildInsights } from "./insights";
import { makeData, makeExpense, makeGoal, makeIncome } from "./test-utils";

const data = makeData({
  incomes: [makeIncome({ id: "pay", name: "Paycheck", grossCents: 200_000, startDate: "2026-01-02" })],
  expenses: [
    makeExpense({ id: "rent", name: "Rent", startDate: "2026-01-01", autopay: true }),
    makeExpense({ id: "phone", name: "Phone", amountCents: 6_000, category: "utilities", startDate: "2026-01-16" }),
  ],
});

describe("calendar events", () => {
  it("lists paydays and bills in date order", () => {
    const events = calendarEvents(data, "2026-01-01", "2026-01-31");
    expect(events.map((event) => `${event.date} ${event.kind} ${event.label}`)).toEqual([
      "2026-01-01 bill Rent",
      "2026-01-02 payday Paycheck",
      "2026-01-16 bill Phone",
      "2026-01-16 payday Paycheck",
      "2026-01-30 payday Paycheck",
    ]);
    expect(events[0]).toMatchObject({ autopay: true, amountCents: 150_000, key: "rent:2026-01-01" });
  });

  it("limits upcoming events to the requested window", () => {
    expect(upcomingEvents(data, "2026-01-15", 7).map((event) => event.date)).toEqual(["2026-01-16", "2026-01-16"]);
  });
});

describe("month grid", () => {
  it("pads to full weeks starting on Sunday", () => {
    const weeks = monthGrid("2026-12", 0);
    expect(weeks[0][0].date).toBe("2026-11-29");
    expect(weeks.at(-1)?.at(-1)?.date).toBe("2027-01-02");
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat().filter((day) => day.inMonth)).toHaveLength(31);
  });

  it("can start weeks on Monday", () => {
    const weeks = monthGrid("2026-02", 1);
    expect(weeks[0][0].date).toBe("2026-01-26");
    expect(weeks.at(-1)?.at(-1)?.date).toBe("2026-03-01");
  });
});

describe("insights", () => {
  it("prompts new users to add data", () => {
    const empty = makeData();
    expect(buildInsights(empty, monthlyPlan(empty), "2026-01").map((i) => i.id)).toEqual(["empty"]);
  });

  it("warns about overspending, budgets and a thin emergency fund", () => {
    const stretched = makeData({
      incomes: [makeIncome({ grossCents: 100_000, frequency: "monthly" })],
      expenses: [makeExpense({ amountCents: 150_000 })],
      budgets: [{ category: "housing", monthlyLimitCents: 120_000 }],
      goals: [makeGoal({ savedCents: 10_000 })],
    });
    const ids = buildInsights(stretched, monthlyPlan(stretched), "2026-01").map((insight) => insight.id);
    expect(ids).toEqual(["negative-cash-flow", "over-budget", "emergency-fund"]);
  });

  it("highlights surplus cash and upcoming extra paychecks", () => {
    const insights = buildInsights(data, monthlyPlan(data), "2026-02");
    expect(insights.map((insight) => insight.id)).toContain("unassigned");
    expect(insights.find((insight) => insight.id === "extra-paycheck-pay")?.title).toBe(
      "Extra paycheck in July 2026",
    );
  });
});
