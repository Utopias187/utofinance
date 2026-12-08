import type { AccountType, DeductionKind, ExpenseCategory, Frequency, GoalKind } from "./types";

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  semimonthly: "Twice a month",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Yearly",
  once: "One time",
};

export const FREQUENCY_HINTS: Partial<Record<Frequency, string>> = {
  semimonthly: "Paid on the 15th and the last day of each month.",
  biweekly: "Every other week from the first date.",
};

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

export const DEDUCTION_KIND_LABELS: Record<DeductionKind, string> = {
  tax: "Tax",
  retirement: "Retirement",
  insurance: "Insurance",
  other: "Other",
};

export const GOAL_KIND_LABELS: Record<GoalKind, string> = {
  emergency: "Emergency fund",
  purchase: "Major purchase",
  debt: "Debt payoff",
  travel: "Travel",
  education: "Education",
  other: "Other",
};

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  "401k": "401(k)",
  "403b": "403(b)",
  ira: "Traditional IRA",
  "roth-ira": "Roth IRA",
  hsa: "HSA",
  brokerage: "Brokerage",
  other: "Other",
};
