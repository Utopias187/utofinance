import type { Expense, FinanceData, Goal, IncomeSource, InvestmentAccount } from "./types";

let counter = 0;
const nextId = (prefix: string) => `${prefix}-${++counter}`;

export function makeIncome(overrides: Partial<IncomeSource> = {}): IncomeSource {
  return {
    id: nextId("income"),
    name: "Salary",
    grossCents: 200_000,
    frequency: "biweekly",
    startDate: "2026-01-02",
    deductions: [],
    ...overrides,
  };
}

export function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: nextId("expense"),
    name: "Rent",
    amountCents: 150_000,
    category: "housing",
    frequency: "monthly",
    startDate: "2026-01-01",
    essential: true,
    autopay: false,
    ...overrides,
  };
}

export function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: nextId("goal"),
    name: "Emergency fund",
    kind: "emergency",
    targetCents: 1_000_000,
    savedCents: 0,
    monthlyContributionCents: 50_000,
    apyBps: 0,
    ...overrides,
  };
}

export function makeAccount(overrides: Partial<InvestmentAccount> = {}): InvestmentAccount {
  return {
    id: nextId("account"),
    name: "Brokerage",
    type: "brokerage",
    balanceCents: 0,
    monthlyContributionCents: 0,
    fundedBy: "cash",
    employerMatchBps: 0,
    expectedReturnBps: 0,
    allocation: { stocks: 80, bonds: 15, cash: 5 },
    ...overrides,
  };
}

export function makeData(overrides: Partial<FinanceData> = {}): FinanceData {
  return {
    incomes: [],
    expenses: [],
    budgets: [],
    goals: [],
    investments: [],
    scenarios: [],
    settings: { currency: "USD", startingBalanceCents: 0, weekStartsOn: 0 },
    ...overrides,
  };
}
