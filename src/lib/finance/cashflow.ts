import { addMonthsToKey, type MonthKey } from "./dates";
import { applyRate, ratioBps, sumCents, type BasisPoints, type Cents } from "./money";
import {
  averageMonthlyCost,
  costInMonth,
  summarizeExpenses,
  type ExpenseTotals,
} from "./expenses";
import { incomeForMonth, totalMonthlyIncome, type MonthIncome, type PaycheckBreakdown } from "./income";
import { employerMatch } from "./investments";
import type { BudgetLimit, ExpenseCategory, FinanceData, Goal, InvestmentAccount } from "./types";

/** Planned monthly transfers to savings goals that are not yet funded. */
export function goalContributions(goals: readonly Goal[]): Cents {
  return sumCents(
    goals.filter((goal) => goal.savedCents < goal.targetCents).map((goal) => goal.monthlyContributionCents),
  );
}

/** Investment deposits paid from take-home cash (payroll-funded ones are already withheld). */
export function cashInvestmentContributions(accounts: readonly InvestmentAccount[]): Cents {
  return sumCents(
    accounts.filter((account) => account.fundedBy === "cash").map((account) => account.monthlyContributionCents),
  );
}

export interface MonthlyPlan {
  income: PaycheckBreakdown;
  expenses: ExpenseTotals;
  goalContributions: Cents;
  cashInvesting: Cents;
  employerMatch: Cents;
  /** Everything set aside: goals, cash investing and payroll retirement deductions. */
  totalSavings: Cents;
  /** Take-home pay left after expenses, goals and cash investing. */
  freeCashFlow: Cents;
  /** Total savings as a share of gross income. */
  savingsRateBps: BasisPoints | null;
}

/** A typical month: recurring items at their average monthly amount. */
export function monthlyPlan(data: Pick<FinanceData, "incomes" | "expenses" | "goals" | "investments">): MonthlyPlan {
  const income = totalMonthlyIncome(data.incomes);
  const expenses = summarizeExpenses(data.expenses, averageMonthlyCost);
  const goals = goalContributions(data.goals);
  const cashInvesting = cashInvestmentContributions(data.investments);
  const totalSavings = goals + cashInvesting + income.deductions.retirement;
  return {
    income,
    expenses,
    goalContributions: goals,
    cashInvesting,
    employerMatch: sumCents(data.investments.map(employerMatch)),
    totalSavings,
    freeCashFlow: income.net - expenses.total - goals - cashInvesting,
    savingsRateBps: ratioBps(totalSavings, income.gross),
  };
}

export interface MonthCashFlow {
  month: MonthKey;
  income: MonthIncome;
  expenses: ExpenseTotals;
  /** Goal contributions plus cash-funded investing. */
  savings: Cents;
  net: Cents;
}

/** A specific calendar month using real paydays and due dates. */
export function cashFlowForMonth(
  data: Pick<FinanceData, "incomes" | "expenses" | "goals" | "investments">,
  month: MonthKey,
): MonthCashFlow {
  const income = incomeForMonth(data.incomes, month);
  const expenses = summarizeExpenses(data.expenses, costInMonth(month));
  const savings = goalContributions(data.goals) + cashInvestmentContributions(data.investments);
  return { month, income, expenses, savings, net: income.net - expenses.total - savings };
}

export function cashFlowRange(
  data: Pick<FinanceData, "incomes" | "expenses" | "goals" | "investments">,
  startMonth: MonthKey,
  months: number,
): MonthCashFlow[] {
  return Array.from({ length: months }, (_, offset) =>
    cashFlowForMonth(data, addMonthsToKey(startMonth, offset)),
  );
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

/** Share of a limit at which a category is flagged as close to its budget. */
export const NEAR_LIMIT_BPS = 9_000;

export function budgetRows(
  limits: readonly BudgetLimit[],
  plannedByCategory: Partial<Record<ExpenseCategory, Cents>>,
): BudgetRow[] {
  const limitMap = new Map(limits.map((limit) => [limit.category, limit.monthlyLimitCents]));
  const categories = new Set<ExpenseCategory>([
    ...limitMap.keys(),
    ...(Object.keys(plannedByCategory) as ExpenseCategory[]),
  ]);

  return [...categories]
    .map((category): BudgetRow => {
      const planned = plannedByCategory[category] ?? 0;
      const limit = limitMap.get(category) ?? null;
      if (limit === null) {
        return { category, limit, planned, remaining: null, usedBps: null, status: "unbudgeted" };
      }
      const usedBps = limit === 0 ? (planned > 0 ? null : 0) : ratioBps(planned, limit);
      let status: BudgetStatus = "under";
      if (planned > limit) status = "over";
      else if (usedBps !== null && usedBps >= NEAR_LIMIT_BPS && limit > 0) status = "near";
      return { category, limit, planned, remaining: limit - planned, usedBps, status };
    })
    .sort((a, b) => b.planned - a.planned || a.category.localeCompare(b.category));
}

export interface RuleBucket {
  actual: Cents;
  target: Cents;
  actualBps: BasisPoints | null;
}

export interface FiftyThirtyTwenty {
  /** After-tax income with payroll retirement added back, the base the rule is applied to. */
  base: Cents;
  needs: RuleBucket;
  wants: RuleBucket;
  savings: RuleBucket;
  unassigned: Cents;
}

export function fiftyThirtyTwenty(plan: MonthlyPlan): FiftyThirtyTwenty {
  const base = plan.income.net + plan.income.deductions.retirement;
  const bucket = (actual: Cents, targetBps: BasisPoints): RuleBucket => ({
    actual,
    target: applyRate(base, targetBps),
    actualBps: ratioBps(actual, base),
  });
  return {
    base,
    needs: bucket(plan.expenses.essential, 5_000),
    wants: bucket(plan.expenses.discretionary, 3_000),
    savings: bucket(plan.totalSavings, 2_000),
    unassigned: plan.freeCashFlow,
  };
}
