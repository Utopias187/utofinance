import type { Expense, FinanceData, IncomeSource } from "@/lib/finance/types";
import { emptyData } from "@/lib/store/defaults";

export function income(overrides: Partial<IncomeSource> = {}): IncomeSource {
  return {
    id: "pay",
    name: "Pay",
    grossCents: 200_000,
    frequency: "biweekly",
    startDate: "2026-01-02",
    deductions: [],
    ...overrides,
  };
}

export function expense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: "rent",
    name: "Rent",
    amountCents: 150_000,
    category: "housing",
    essential: true,
    autopay: false,
    frequency: "monthly",
    startDate: "2026-01-01",
    ...overrides,
  };
}

export function plan(overrides: Partial<FinanceData> = {}): FinanceData {
  return { ...emptyData(), ...overrides };
}
