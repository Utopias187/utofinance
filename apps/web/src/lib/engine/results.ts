/**
 * Shapes returned by the Rust engine through serde-wasm-bindgen
 * (json-compatible mode, so `Option::None` arrives as `null`).
 */
import type { BasisPoints, Cents, ExpenseCategory, ISODate, MonthKey } from "@/lib/finance/types";

export interface DeductionTotals {
  tax: Cents;
  retirement: Cents;
  insurance: Cents;
  other: Cents;
}

export interface PayBreakdown {
  gross: Cents;
  deductions: DeductionTotals;
  totalDeductions: Cents;
  net: Cents;
}

export interface MonthIncome extends PayBreakdown {
  paychecks: number;
}

export interface ExpenseTotals {
  total: Cents;
  essential: Cents;
  discretionary: Cents;
  byCategory: Partial<Record<ExpenseCategory, Cents>>;
}

export interface MonthlyPlan {
  income: PayBreakdown;
  expenses: ExpenseTotals;
  goalContributions: Cents;
  cashInvesting: Cents;
  employerMatch: Cents;
  totalSavings: Cents;
  freeCashFlow: Cents;
  savingsRateBps: BasisPoints | null;
}

export interface MonthCashFlow {
  month: MonthKey;
  income: MonthIncome;
  expenses: ExpenseTotals;
  savings: Cents;
  net: Cents;
}

export type BudgetStatus = "under" | "near" | "over" | "unbudgeted";

export interface BudgetRow {
  category: ExpenseCategory;
  limit: Cents | null;
  planned: Cents;
  remaining: Cents | null;
  usedBps: BasisPoints | null;
  status: BudgetStatus;
}

export interface RuleBucket {
  actual: Cents;
  target: Cents;
  actualBps: BasisPoints | null;
}

export interface FiftyThirtyTwenty {
  base: Cents;
  needs: RuleBucket;
  wants: RuleBucket;
  savings: RuleBucket;
  unassigned: Cents;
}

export interface BudgetReport {
  month: MonthKey;
  rows: BudgetRow[];
  totalLimit: Cents;
  totalPlanned: Cents;
  rule: FiftyThirtyTwenty;
}

export type GoalStatus = "complete" | "on-track" | "behind" | "no-deadline" | "stalled";

export interface GoalProjection {
  goalId: string;
  remaining: Cents;
  progressBps: BasisPoints;
  monthsToGoal: number | null;
  projectedMonth: MonthKey | null;
  monthsUntilDeadline: number | null;
  requiredMonthly: Cents | null;
  status: GoalStatus;
}

export interface BalancePoint {
  month: MonthKey;
  balance: Cents;
}

export interface InvestmentYear {
  year: number;
  balance: Cents;
  contributions: Cents;
  growth: Cents;
}

export interface InvestmentOverview {
  portfolio: InvestmentYear[];
  accounts: { id: string; employerMatch: Cents; projectedBalance: Cents }[];
  allocation: { stocks: number; bonds: number; cash: number } | null;
}

export interface SimulationPoint {
  month: MonthKey;
  income: Cents;
  expenses: Cents;
  savings: Cents;
  events: Cents;
  net: Cents;
  cash: Cents;
  saved: Cents;
}

export interface SimulationSummary {
  endingCash: Cents;
  lowestCash: Cents;
  lowestCashMonth: MonthKey | null;
  firstNegativeMonth: MonthKey | null;
  negativeMonths: number;
  totalSaved: Cents;
  averageNet: Cents;
}

export interface SimulationResult {
  points: SimulationPoint[];
  summary: SimulationSummary;
}

export interface CalendarEvent {
  date: ISODate;
  kind: "bill" | "payday";
  sourceId: string;
  label: string;
  amountCents: Cents;
  autopay: boolean;
}

export interface ExtraPaycheckMonth {
  incomeId: string;
  month: MonthKey;
  paychecks: number;
  extraNet: Cents;
}

export type Insight =
  | { kind: "empty" }
  | { kind: "negativeCashFlow"; shortfall: Cents }
  | { kind: "unassigned"; amount: Cents }
  | { kind: "overBudget"; categories: ExpenseCategory[] }
  | { kind: "emergencyFund"; cushion: Cents; saved: Cents | null }
  | {
      kind: "extraPaycheck";
      incomeId: string;
      incomeName: string;
      month: MonthKey;
      paychecks: number;
      extraNet: Cents;
    };

export interface IncomeSummary {
  id: string;
  paycheck: PayBreakdown;
  monthly: PayBreakdown;
  nextPayday: ISODate | null;
}

export interface ExpenseSummary {
  id: string;
  monthly: Cents;
  nextDue: ISODate | null;
}

export interface Dashboard {
  plan: MonthlyPlan;
  insights: Insight[];
  upcoming: CalendarEvent[];
  cashFlow: MonthCashFlow[];
  goals: GoalProjection[];
  portfolio: InvestmentYear[];
}

export interface IncomePreview {
  paycheck: PayBreakdown;
  monthly: PayBreakdown;
}
