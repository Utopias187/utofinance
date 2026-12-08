import { create } from "zustand";
import type {
  Cents,
  ExpenseCategory,
  Expense,
  FinanceData,
  Goal,
  IncomeSource,
  InvestmentAccount,
  Scenario,
  Settings,
} from "@/lib/finance/types";
import { emptyData } from "./defaults";

export type LoadStatus = "loading" | "ready" | "error";

/** Collections whose items carry an id and are edited one at a time. */
export interface Collections {
  incomes: IncomeSource;
  expenses: Expense;
  goals: Goal;
  investments: InvestmentAccount;
  scenarios: Scenario;
}
export type CollectionName = keyof Collections;

interface FinanceState {
  status: LoadStatus;
  /** False when the browser refused IndexedDB; the plan then lives only in this tab. */
  persistent: boolean;
  error: string | null;
  data: FinanceData;
  upsert<K extends CollectionName>(collection: K, item: Collections[K]): void;
  remove(collection: CollectionName, id: string): void;
  setBudget(category: ExpenseCategory, monthlyLimitCents: Cents | null): void;
  updateSettings(patch: Partial<Settings>): void;
  replaceData(data: FinanceData): void;
  resetData(): void;
}

function upsertById<T extends { id: string }>(items: readonly T[], item: T): T[] {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index === -1) return [...items, item];
  return items.map((existing, i) => (i === index ? item : existing));
}

export const useFinanceStore = create<FinanceState>()((set) => ({
  status: "loading",
  persistent: true,
  error: null,
  data: emptyData(),
  upsert: (collection, item) =>
    set((state) => ({
      data: { ...state.data, [collection]: upsertById(state.data[collection] as Collections[typeof collection][], item) },
    })),
  remove: (collection, id) =>
    set((state) => ({
      data: {
        ...state.data,
        [collection]: (state.data[collection] as { id: string }[]).filter((item) => item.id !== id),
      },
    })),
  setBudget: (category, monthlyLimitCents) =>
    set((state) => {
      const others = state.data.budgets.filter((budget) => budget.category !== category);
      const budgets = monthlyLimitCents === null ? others : [...others, { category, monthlyLimitCents }];
      return { data: { ...state.data, budgets } };
    }),
  updateSettings: (patch) => set((state) => ({ data: { ...state.data, settings: { ...state.data.settings, ...patch } } })),
  replaceData: (data) => set({ data }),
  resetData: () => set({ data: emptyData() }),
}));

export function newId(): string {
  return crypto.randomUUID();
}
