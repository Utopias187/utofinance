import { describe, expect, it } from "vitest";
import {
  employerMatch,
  isValidAllocation,
  portfolioAllocation,
  projectAccount,
  projectPortfolio,
} from "./investments";
import { makeAccount } from "./test-utils";

describe("investment projections", () => {
  it("adds contributions without growth at a zero return", () => {
    const points = projectAccount(makeAccount({ balanceCents: 100_000, monthlyContributionCents: 10_000 }), 2);
    expect(points[2]).toEqual({ year: 2, balance: 340_000, contributions: 240_000, growth: 0 });
  });

  it("compounds monthly to the stated annual return", () => {
    const [, yearOne] = projectAccount(makeAccount({ balanceCents: 1_000_000, expectedReturnBps: 700 }), 1);
    expect(Math.abs(yearOne.balance - 1_070_000)).toBeLessThanOrEqual(2);
    expect(yearOne.growth).toBe(yearOne.balance - 1_000_000);
  });

  it("includes the employer match in deposits", () => {
    const account = makeAccount({ monthlyContributionCents: 50_000, employerMatchBps: 5_000 });
    expect(employerMatch(account)).toBe(25_000);
    expect(projectAccount(account, 1)[1].contributions).toBe(900_000);
  });

  it("sums accounts into a portfolio projection", () => {
    const accounts = [
      makeAccount({ balanceCents: 100_000, monthlyContributionCents: 10_000 }),
      makeAccount({ balanceCents: 50_000 }),
    ];
    const portfolio = projectPortfolio(accounts, 3);
    expect(portfolio).toHaveLength(4);
    expect(portfolio[0].balance).toBe(150_000);
    expect(portfolio[3].balance).toBe(150_000 + 360_000);
  });

  it("returns only the starting point for an empty portfolio", () => {
    expect(projectPortfolio([], 2).map((point) => point.balance)).toEqual([0, 0, 0]);
  });
});

describe("allocation", () => {
  it("weights allocation by balance", () => {
    const allocation = portfolioAllocation([
      makeAccount({ balanceCents: 300_000, allocation: { stocks: 100, bonds: 0, cash: 0 } }),
      makeAccount({ balanceCents: 100_000, allocation: { stocks: 0, bonds: 60, cash: 40 } }),
    ]);
    expect(allocation).toEqual({ stocks: 75, bonds: 15, cash: 10 });
  });

  it("returns null with no invested balance", () => {
    expect(portfolioAllocation([makeAccount()])).toBeNull();
  });

  it("validates allocations that sum to 100", () => {
    expect(isValidAllocation({ stocks: 70, bonds: 20, cash: 10 })).toBe(true);
    expect(isValidAllocation({ stocks: 70, bonds: 20, cash: 5 })).toBe(false);
    expect(isValidAllocation({ stocks: 110, bonds: -10, cash: 0 })).toBe(false);
  });
});
