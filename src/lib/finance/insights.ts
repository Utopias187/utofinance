import { formatMonthLabel, type MonthKey } from "./dates";
import { formatMoney, type CurrencyCode } from "./money";
import { budgetRows, type MonthlyPlan } from "./cashflow";
import { CATEGORY_LABELS } from "./expenses";
import { extraPaycheckMonths } from "./income";
import type { FinanceData } from "./types";

export type InsightTone = "critical" | "warning" | "positive" | "info";

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  detail: string;
}

/** Recommended cushion for the emergency fund, in months of essential spending. */
export const EMERGENCY_FUND_MONTHS = 3;

export function buildInsights(
  data: FinanceData,
  plan: MonthlyPlan,
  currentMonth: MonthKey,
): Insight[] {
  const currency: CurrencyCode = data.settings.currency;
  const money = (cents: number) => formatMoney(cents, currency);
  const insights: Insight[] = [];

  if (data.incomes.length === 0 && data.expenses.length === 0) {
    return [
      {
        id: "empty",
        tone: "info",
        title: "Start with your income",
        detail: "Add a paycheck and your regular bills to see cash flow, budgets and projections.",
      },
    ];
  }

  if (plan.freeCashFlow < 0) {
    insights.push({
      id: "negative-cash-flow",
      tone: "critical",
      title: "Spending exceeds take-home pay",
      detail: `A typical month runs ${money(-plan.freeCashFlow)} short after bills and savings. Trim expenses or lower contributions.`,
    });
  } else if (plan.income.net > 0 && plan.freeCashFlow > 0) {
    insights.push({
      id: "unassigned",
      tone: "positive",
      title: `${money(plan.freeCashFlow)} unassigned each month`,
      detail: "Consider directing it to a goal or investment account.",
    });
  }

  const overBudget = budgetRows(data.budgets, plan.expenses.byCategory).filter((row) => row.status === "over");
  if (overBudget.length > 0) {
    const names = overBudget.map((row) => CATEGORY_LABELS[row.category]).join(", ");
    insights.push({
      id: "over-budget",
      tone: "warning",
      title: `${overBudget.length} ${overBudget.length === 1 ? "category is" : "categories are"} over budget`,
      detail: `Planned spending is above the limit for ${names}.`,
    });
  }

  const emergency = data.goals.find((goal) => goal.kind === "emergency");
  const cushion = plan.expenses.essential * EMERGENCY_FUND_MONTHS;
  if (plan.expenses.essential > 0 && (!emergency || emergency.savedCents < cushion)) {
    insights.push({
      id: "emergency-fund",
      tone: "warning",
      title: "Emergency fund below three months",
      detail: `Three months of essential costs is about ${money(cushion)}.${
        emergency ? ` You have ${money(emergency.savedCents)} saved.` : " Add an emergency fund goal to track it."
      }`,
    });
  }

  for (const income of data.incomes) {
    const [next] = extraPaycheckMonths(income, currentMonth, 12);
    if (next) {
      insights.push({
        id: `extra-paycheck-${income.id}`,
        tone: "info",
        title: `Extra paycheck in ${formatMonthLabel(next.month)}`,
        detail: `${income.name} pays ${next.paychecks} times that month, about ${money(next.extraNet)} more than usual.`,
      });
    }
  }

  return insights;
}
