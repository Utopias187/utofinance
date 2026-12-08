import { addDays, addMonths, toMonthKey, weekday } from "@/lib/finance/calendar-dates";
import type { FinanceData, ISODate } from "@/lib/finance/types";
import { DEFAULT_SETTINGS } from "./defaults";

const FRIDAY = 5;

/**
 * A realistic single-earner household, dated relative to `today` so the
 * demo always shows upcoming paydays, bills and live projections.
 */
export function buildSampleData(today: ISODate): FinanceData {
  const lastFriday = addDays(today, -((weekday(today) - FRIDAY + 7) % 7));
  const payAnchor = addDays(lastFriday, -28);
  const thisMonth = toMonthKey(today);
  const monthDay = (offset: number, day: number) =>
    `${addMonths(thisMonth, offset)}-${String(day).padStart(2, "0")}`;

  return {
    incomes: [
      {
        id: "sample-salary",
        name: "Salary — Northwind Labs",
        grossCents: 315_000,
        frequency: "biweekly",
        startDate: payAnchor,
        deductions: [
          { id: "sample-fed", name: "Federal income tax", kind: "tax", amount: { type: "percent", rateBps: 1_200 } },
          { id: "sample-state", name: "State income tax", kind: "tax", amount: { type: "percent", rateBps: 450 } },
          { id: "sample-fica", name: "Social Security & Medicare", kind: "tax", amount: { type: "percent", rateBps: 765 } },
          { id: "sample-401k", name: "401(k)", kind: "retirement", amount: { type: "percent", rateBps: 600 } },
          { id: "sample-medical", name: "Medical insurance", kind: "insurance", amount: { type: "fixed", amountCents: 8_640 } },
          { id: "sample-dental", name: "Dental & vision", kind: "insurance", amount: { type: "fixed", amountCents: 920 } },
        ],
      },
      {
        id: "sample-freelance",
        name: "Freelance design retainer",
        grossCents: 65_000,
        frequency: "monthly",
        startDate: monthDay(-2, 25),
        deductions: [],
      },
    ],
    expenses: [
      { id: "sample-rent", name: "Rent", amountCents: 165_000, category: "housing", frequency: "monthly", startDate: monthDay(-3, 1), essential: true, autopay: true },
      { id: "sample-electric", name: "Electric", amountCents: 9_500, category: "utilities", frequency: "monthly", startDate: monthDay(-3, 12), essential: true, autopay: true },
      { id: "sample-internet", name: "Internet", amountCents: 6_500, category: "utilities", frequency: "monthly", startDate: monthDay(-3, 18), essential: true, autopay: true },
      { id: "sample-phone", name: "Phone plan", amountCents: 5_500, category: "utilities", frequency: "monthly", startDate: monthDay(-3, 22), essential: true, autopay: true },
      { id: "sample-groceries", name: "Groceries", amountCents: 12_000, category: "groceries", frequency: "weekly", startDate: addDays(lastFriday, 1), essential: true, autopay: false },
      { id: "sample-dining", name: "Dining out", amountCents: 4_500, category: "dining", frequency: "weekly", startDate: lastFriday, essential: false, autopay: false },
      { id: "sample-car", name: "Car loan", amountCents: 34_500, category: "debt", frequency: "monthly", startDate: monthDay(-3, 20), essential: true, autopay: true },
      { id: "sample-student", name: "Student loan", amountCents: 21_000, category: "debt", frequency: "monthly", startDate: monthDay(-3, 8), essential: true, autopay: true },
      { id: "sample-auto-ins", name: "Auto insurance", amountCents: 39_000, category: "insurance", frequency: "quarterly", startDate: monthDay(-1, 5), essential: true, autopay: true },
      { id: "sample-renters", name: "Renter's insurance", amountCents: 18_000, category: "insurance", frequency: "annual", startDate: monthDay(2, 14), essential: true, autopay: false },
      { id: "sample-gas", name: "Gas", amountCents: 5_000, category: "transportation", frequency: "weekly", startDate: addDays(lastFriday, 3), essential: true, autopay: false },
      { id: "sample-gym", name: "Gym membership", amountCents: 4_000, category: "personal", frequency: "monthly", startDate: monthDay(-3, 3), essential: false, autopay: true },
      { id: "sample-streaming", name: "Streaming services", amountCents: 2_299, category: "subscriptions", frequency: "monthly", startDate: monthDay(-3, 9), essential: false, autopay: true },
      { id: "sample-trip", name: "Flights for summer trip", amountCents: 120_000, category: "travel", frequency: "once", startDate: monthDay(4, 10), essential: false, autopay: false },
    ],
    budgets: [
      { category: "housing", monthlyLimitCents: 170_000 },
      { category: "utilities", monthlyLimitCents: 25_000 },
      { category: "groceries", monthlyLimitCents: 55_000 },
      { category: "dining", monthlyLimitCents: 20_000 },
      { category: "transportation", monthlyLimitCents: 25_000 },
      { category: "debt", monthlyLimitCents: 55_500 },
      { category: "subscriptions", monthlyLimitCents: 2_000 },
      { category: "personal", monthlyLimitCents: 6_000 },
    ],
    goals: [
      { id: "sample-emergency", name: "Emergency fund", kind: "emergency", targetCents: 1_500_000, savedCents: 620_000, monthlyContributionCents: 40_000, apyBps: 410 },
      { id: "sample-home", name: "Home down payment", kind: "purchase", targetCents: 4_000_000, savedCents: 850_000, monthlyContributionCents: 50_000, targetDate: monthDay(60, 1), apyBps: 400 },
      { id: "sample-japan", name: "Japan trip", kind: "travel", targetCents: 500_000, savedCents: 120_000, monthlyContributionCents: 25_000, targetDate: monthDay(14, 1), apyBps: 0 },
    ],
    investments: [
      { id: "sample-401k-acct", name: "Northwind 401(k)", type: "401k", balanceCents: 2_450_000, monthlyContributionCents: 40_950, fundedBy: "paycheck", employerMatchBps: 5_000, expectedReturnBps: 700, allocation: { stocks: 90, bonds: 10, cash: 0 } },
      { id: "sample-roth", name: "Roth IRA", type: "roth-ira", balanceCents: 820_000, monthlyContributionCents: 25_000, fundedBy: "cash", employerMatchBps: 0, expectedReturnBps: 700, allocation: { stocks: 80, bonds: 15, cash: 5 } },
      { id: "sample-brokerage", name: "Index fund brokerage", type: "brokerage", balanceCents: 310_000, monthlyContributionCents: 10_000, fundedBy: "cash", employerMatchBps: 0, expectedReturnBps: 650, allocation: { stocks: 100, bonds: 0, cash: 0 } },
    ],
    scenarios: [
      {
        id: "sample-job-loss",
        name: "Three months without a paycheck",
        horizonMonths: 18,
        incomeChangeBps: 0,
        expenseChangeBps: -1_000,
        extraMonthlyExpenseCents: 0,
        extraMonthlySavingsCents: 0,
        incomeInterruption: { startOffset: 2, months: 3 },
        events: [{ id: "sample-severance", label: "Severance", monthOffset: 2, amountCents: 400_000 }],
      },
      {
        id: "sample-promotion",
        name: "Promotion with a raise",
        horizonMonths: 24,
        incomeChangeBps: 1_200,
        expenseChangeBps: 0,
        extraMonthlyExpenseCents: 0,
        extraMonthlySavingsCents: 30_000,
        incomeInterruption: null,
        events: [{ id: "sample-bonus", label: "Signing bonus", monthOffset: 1, amountCents: 250_000 }],
      },
    ],
    settings: { ...DEFAULT_SETTINGS, startingBalanceCents: 485_000 },
  };
}
