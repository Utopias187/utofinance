import type { BasisPoints, Cents, CurrencyCode } from "./money";
import type { ISODate } from "./dates";

export const FREQUENCIES = [
  "weekly",
  "biweekly",
  "semimonthly",
  "monthly",
  "quarterly",
  "annual",
  "once",
] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export type RecurringFrequency = Exclude<Frequency, "once">;

export interface Schedule {
  frequency: Frequency;
  /** First occurrence; also the anchor for weekly, biweekly, monthly, quarterly and annual steps. */
  startDate: ISODate;
  /** Optional last day an occurrence may fall on. */
  endDate?: ISODate;
}

export const DEDUCTION_KINDS = ["tax", "retirement", "insurance", "other"] as const;
export type DeductionKind = (typeof DEDUCTION_KINDS)[number];

export type DeductionAmount =
  | { type: "fixed"; amountCents: Cents }
  | { type: "percent"; rateBps: BasisPoints };

export interface Deduction {
  id: string;
  name: string;
  kind: DeductionKind;
  amount: DeductionAmount;
}

export interface IncomeSource extends Schedule {
  id: string;
  name: string;
  /** Gross pay for a single paycheck or payment. */
  grossCents: Cents;
  /** Applied to every paycheck. */
  deductions: Deduction[];
}

export const EXPENSE_CATEGORIES = [
  "housing",
  "utilities",
  "transportation",
  "groceries",
  "dining",
  "insurance",
  "healthcare",
  "debt",
  "subscriptions",
  "childcare",
  "education",
  "personal",
  "entertainment",
  "travel",
  "gifts",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense extends Schedule {
  id: string;
  name: string;
  amountCents: Cents;
  category: ExpenseCategory;
  /** Essential costs count as needs in the 50/30/20 breakdown. */
  essential: boolean;
  autopay: boolean;
}

export interface BudgetLimit {
  category: ExpenseCategory;
  monthlyLimitCents: Cents;
}

export const GOAL_KINDS = ["emergency", "purchase", "debt", "travel", "education", "other"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export interface Goal {
  id: string;
  name: string;
  kind: GoalKind;
  targetCents: Cents;
  savedCents: Cents;
  monthlyContributionCents: Cents;
  targetDate?: ISODate;
  /** Annual percentage yield earned on the saved balance. */
  apyBps: BasisPoints;
}

export const ACCOUNT_TYPES = ["401k", "403b", "ira", "roth-ira", "hsa", "brokerage", "other"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface Allocation {
  stocks: number;
  bonds: number;
  cash: number;
}

export interface InvestmentAccount {
  id: string;
  name: string;
  type: AccountType;
  balanceCents: Cents;
  monthlyContributionCents: Cents;
  /**
   * "paycheck" contributions are already withheld as payroll deductions, so
   * they are not subtracted from take-home cash flow a second time.
   */
  fundedBy: "paycheck" | "cash";
  /** Employer match as a share of the employee contribution (5000 = 50%). */
  employerMatchBps: BasisPoints;
  expectedReturnBps: BasisPoints;
  allocation: Allocation;
}

export interface ScenarioEvent {
  id: string;
  label: string;
  /** Months after the simulation start; 0 is the first simulated month. */
  monthOffset: number;
  /** Positive adds cash (bonus, sale), negative removes it (repair, purchase). */
  amountCents: Cents;
}

export interface Scenario {
  id: string;
  name: string;
  horizonMonths: number;
  incomeChangeBps: BasisPoints;
  expenseChangeBps: BasisPoints;
  extraMonthlyExpenseCents: Cents;
  extraMonthlySavingsCents: Cents;
  incomeInterruption: { startOffset: number; months: number } | null;
  events: ScenarioEvent[];
}

export interface Settings {
  currency: CurrencyCode;
  /** Cash on hand today; the starting point for projections. */
  startingBalanceCents: Cents;
  weekStartsOn: 0 | 1;
}

export interface FinanceData {
  incomes: IncomeSource[];
  expenses: Expense[];
  budgets: BudgetLimit[];
  goals: Goal[];
  investments: InvestmentAccount[];
  scenarios: Scenario[];
  settings: Settings;
}
