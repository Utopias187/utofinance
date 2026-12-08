import type { FinanceData, Settings } from "@/lib/finance/types";

export const DEFAULT_SETTINGS: Settings = {
  currency: "USD",
  startingBalanceCents: 0,
  weekStartsOn: 0,
};

export function emptyData(): FinanceData {
  return {
    incomes: [],
    expenses: [],
    budgets: [],
    goals: [],
    investments: [],
    scenarios: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function hasAnyData(data: FinanceData): boolean {
  return (
    data.incomes.length > 0 ||
    data.expenses.length > 0 ||
    data.goals.length > 0 ||
    data.investments.length > 0 ||
    data.budgets.length > 0
  );
}
