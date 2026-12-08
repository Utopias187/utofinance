import { describe, expect, it } from "vitest";
import { goalBalanceSeries, monthsToReach, projectGoal, requiredMonthlyContribution } from "./goals";
import { growOneMonth, monthlyRateFromAnnual } from "./growth";
import { makeGoal } from "./test-utils";

describe("goal timelines", () => {
  it("counts months without interest", () => {
    expect(monthsToReach(0, 100_000, 10_000, 0)).toBe(10);
    expect(monthsToReach(5_000, 100_000, 10_000, 0)).toBe(10);
    expect(monthsToReach(100_000, 100_000, 0, 0)).toBe(0);
  });

  it("reaches the target sooner with interest", () => {
    const withoutInterest = monthsToReach(0, 1_000_000, 20_000, 0);
    const withInterest = monthsToReach(0, 1_000_000, 20_000, 450);
    expect(withoutInterest).toBe(50);
    expect(withInterest).toBeLessThan(50);
  });

  it("reports goals that can never be reached", () => {
    expect(monthsToReach(1_000, 100_000, 0, 0)).toBeNull();
  });

  it("matches the effective annual yield after twelve months", () => {
    const rate = monthlyRateFromAnnual(500);
    let balance = 1_000_000;
    for (let month = 0; month < 12; month += 1) balance = growOneMonth(balance, rate, 0);
    expect(Math.abs(balance - 1_050_000)).toBeLessThanOrEqual(2);
  });
});

describe("required contribution", () => {
  it("divides evenly without interest and rounds up", () => {
    expect(requiredMonthlyContribution(0, 100_000, 3, 0)).toBe(33_334);
    expect(requiredMonthlyContribution(90_000, 100_000, 0, 0)).toBe(10_000);
    expect(requiredMonthlyContribution(120_000, 100_000, 6, 0)).toBe(0);
  });

  it("produces a payment that actually reaches the target with interest", () => {
    const months = 36;
    const payment = requiredMonthlyContribution(250_000, 2_000_000, months, 425);
    const rate = monthlyRateFromAnnual(425);
    let balance = 250_000;
    for (let month = 0; month < months; month += 1) balance = growOneMonth(balance, rate, payment);
    expect(balance).toBeGreaterThanOrEqual(2_000_000);
    expect(balance - 2_000_000).toBeLessThan(months * 2);
  });
});

describe("projectGoal", () => {
  it("flags goals that are behind their deadline", () => {
    const goal = makeGoal({ targetCents: 600_000, monthlyContributionCents: 10_000, targetDate: "2027-06-30" });
    const projection = projectGoal(goal, "2026-12");
    expect(projection.monthsUntilDeadline).toBe(6);
    expect(projection.status).toBe("behind");
    expect(projection.requiredMonthly).toBe(100_000);
    expect(projection.projectedMonth).toBe("2031-12");
  });

  it("marks on-track, complete, open-ended and stalled goals", () => {
    expect(
      projectGoal(makeGoal({ targetCents: 60_000, monthlyContributionCents: 10_000, targetDate: "2027-12-01" }), "2026-12")
        .status,
    ).toBe("on-track");
    expect(projectGoal(makeGoal({ targetCents: 10_000, savedCents: 12_000 }), "2026-12")).toMatchObject({
      status: "complete",
      remaining: 0,
      progressBps: 10_000,
    });
    expect(projectGoal(makeGoal(), "2026-12").status).toBe("no-deadline");
    expect(projectGoal(makeGoal({ monthlyContributionCents: 0 }), "2026-12").status).toBe("stalled");
  });

  it("builds a balance series that stops at the target", () => {
    const series = goalBalanceSeries(makeGoal({ targetCents: 30_000, monthlyContributionCents: 10_000 }), "2026-12", 24);
    expect(series.map((point) => point.balance)).toEqual([0, 10_000, 20_000, 30_000]);
    expect(series.at(-1)?.month).toBe("2027-03");
  });
});
