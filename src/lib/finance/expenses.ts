import type { MonthKey } from "./dates";
import type { Cents } from "./money";
import { monthlyEquivalent, occurrencesInMonth } from "./schedule";
import type { Expense, ExpenseCategory } from "./types";

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  housing: "Housing",
  utilities: "Utilities",
  transportation: "Transportation",
  groceries: "Groceries",
  dining: "Dining out",
  insurance: "Insurance",
  healthcare: "Healthcare",
  debt: "Debt payments",
  subscriptions: "Subscriptions",
  childcare: "Childcare",
  education: "Education",
  personal: "Personal care",
  entertainment: "Entertainment",
  travel: "Travel",
  gifts: "Gifts & giving",
  other: "Other",
};

export type ExpenseAmountFn = (expense: Expense) => Cents;

/** Average monthly cost of recurring expenses; one-time costs are excluded. */
export const averageMonthlyCost: ExpenseAmountFn = (expense) =>
  monthlyEquivalent(expense.amountCents, expense.frequency);

/** Cost that actually falls in a calendar month, including one-time costs. */
export function costInMonth(month: MonthKey): ExpenseAmountFn {
  return (expense) => expense.amountCents * occurrencesInMonth(expense, month).length;
}

export interface ExpenseTotals {
  total: Cents;
  essential: Cents;
  discretionary: Cents;
  byCategory: Partial<Record<ExpenseCategory, Cents>>;
}

export function summarizeExpenses(expenses: readonly Expense[], amountOf: ExpenseAmountFn): ExpenseTotals {
  const byCategory: Partial<Record<ExpenseCategory, Cents>> = {};
  let essential = 0;
  let discretionary = 0;
  for (const expense of expenses) {
    const amount = amountOf(expense);
    if (amount === 0) continue;
    byCategory[expense.category] = (byCategory[expense.category] ?? 0) + amount;
    if (expense.essential) essential += amount;
    else discretionary += amount;
  }
  return { total: essential + discretionary, essential, discretionary, byCategory };
}

export interface CategoryShare {
  category: ExpenseCategory;
  amount: Cents;
}

export function categoryShares(totals: ExpenseTotals): CategoryShare[] {
  return Object.entries(totals.byCategory)
    .map(([category, amount]) => ({ category: category as ExpenseCategory, amount: amount ?? 0 }))
    .filter((share) => share.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}
