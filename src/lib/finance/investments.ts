import { applyRate, sumCents, type Cents } from "./money";
import { growOneMonth, monthlyRateFromAnnual } from "./growth";
import type { AccountType, Allocation, InvestmentAccount } from "./types";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  "401k": "401(k)",
  "403b": "403(b)",
  ira: "Traditional IRA",
  "roth-ira": "Roth IRA",
  hsa: "HSA",
  brokerage: "Brokerage",
  other: "Other",
};

export function employerMatch(account: InvestmentAccount): Cents {
  return applyRate(account.monthlyContributionCents, account.employerMatchBps);
}

export interface InvestmentYear {
  year: number;
  balance: Cents;
  /** Cumulative deposits including employer match, excluding the starting balance. */
  contributions: Cents;
  growth: Cents;
}

/** Year-end balances with monthly compounding and end-of-month deposits. */
export function projectAccount(account: InvestmentAccount, years: number): InvestmentYear[] {
  const rate = monthlyRateFromAnnual(account.expectedReturnBps);
  const deposit = account.monthlyContributionCents + employerMatch(account);
  const points: InvestmentYear[] = [
    { year: 0, balance: account.balanceCents, contributions: 0, growth: 0 },
  ];
  let balance = account.balanceCents;
  for (let year = 1; year <= years; year += 1) {
    for (let month = 0; month < 12; month += 1) balance = growOneMonth(balance, rate, deposit);
    const contributions = deposit * 12 * year;
    points.push({
      year,
      balance,
      contributions,
      growth: balance - account.balanceCents - contributions,
    });
  }
  return points;
}

export function projectPortfolio(accounts: readonly InvestmentAccount[], years: number): InvestmentYear[] {
  const projections = accounts.map((account) => projectAccount(account, years));
  return Array.from({ length: years + 1 }, (_, year) => ({
    year,
    balance: sumCents(projections.map((points) => points[year].balance)),
    contributions: sumCents(projections.map((points) => points[year].contributions)),
    growth: sumCents(projections.map((points) => points[year].growth)),
  }));
}

/** Balance-weighted allocation across accounts, in whole percent; null with no balances. */
export function portfolioAllocation(accounts: readonly InvestmentAccount[]): Allocation | null {
  const total = sumCents(accounts.map((account) => account.balanceCents));
  if (total <= 0) return null;
  const weighted = (key: keyof Allocation) =>
    accounts.reduce((sum, account) => sum + account.balanceCents * account.allocation[key], 0) / total;
  return {
    stocks: Math.round(weighted("stocks") * 10) / 10,
    bonds: Math.round(weighted("bonds") * 10) / 10,
    cash: Math.round(weighted("cash") * 10) / 10,
  };
}

export function isValidAllocation(allocation: Allocation): boolean {
  const parts = [allocation.stocks, allocation.bonds, allocation.cash];
  return parts.every((part) => part >= 0 && part <= 100) && parts.reduce((a, b) => a + b, 0) === 100;
}
