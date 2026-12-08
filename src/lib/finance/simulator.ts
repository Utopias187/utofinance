import { addMonthsToKey, type MonthKey } from "./dates";
import { applyRate, sumCents, type Cents } from "./money";
import { cashFlowForMonth } from "./cashflow";
import type { FinanceData, Scenario } from "./types";

export const MAX_HORIZON_MONTHS = 120;

export interface SimulationPoint {
  month: MonthKey;
  income: Cents;
  expenses: Cents;
  savings: Cents;
  events: Cents;
  net: Cents;
  /** Cash on hand at the end of the month. */
  cash: Cents;
  /** Running total moved into goals and investments. */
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

export function emptyScenario(id: string, name = "New scenario"): Scenario {
  return {
    id,
    name,
    horizonMonths: 24,
    incomeChangeBps: 0,
    expenseChangeBps: 0,
    extraMonthlyExpenseCents: 0,
    extraMonthlySavingsCents: 0,
    incomeInterruption: null,
    events: [],
  };
}

const withChange = (amount: Cents, changeBps: number) => amount + applyRate(amount, changeBps);

function isInterrupted(scenario: Scenario | null, offset: number): boolean {
  const interruption = scenario?.incomeInterruption;
  if (!interruption) return false;
  return offset >= interruption.startOffset && offset < interruption.startOffset + interruption.months;
}

/**
 * Month-by-month cash projection. With no scenario it is the baseline plan;
 * a scenario layers income/expense changes, interruptions and one-off events
 * on top of the same real paydays and due dates.
 */
export function simulate(
  data: FinanceData,
  scenario: Scenario | null,
  startMonth: MonthKey,
  horizonMonths = scenario?.horizonMonths ?? 24,
): SimulationResult {
  const months = Math.max(1, Math.min(MAX_HORIZON_MONTHS, Math.floor(horizonMonths)));
  const points: SimulationPoint[] = [];
  let cash = data.settings.startingBalanceCents;
  let saved = 0;

  for (let offset = 0; offset < months; offset += 1) {
    const month = addMonthsToKey(startMonth, offset);
    const base = cashFlowForMonth(data, month);
    const income = isInterrupted(scenario, offset)
      ? 0
      : withChange(base.income.net, scenario?.incomeChangeBps ?? 0);
    const expenses =
      withChange(base.expenses.total, scenario?.expenseChangeBps ?? 0) +
      (scenario?.extraMonthlyExpenseCents ?? 0);
    const savings = base.savings + (scenario?.extraMonthlySavingsCents ?? 0);
    const events = sumCents(
      (scenario?.events ?? []).filter((event) => event.monthOffset === offset).map((event) => event.amountCents),
    );
    const net = income - expenses - savings + events;
    cash += net;
    saved += savings;
    points.push({ month, income, expenses, savings, events, net, cash, saved });
  }

  return { points, summary: summarize(points) };
}

function summarize(points: readonly SimulationPoint[]): SimulationSummary {
  let lowest: SimulationPoint | null = null;
  let firstNegative: SimulationPoint | null = null;
  let negativeMonths = 0;
  for (const point of points) {
    if (!lowest || point.cash < lowest.cash) lowest = point;
    if (point.cash < 0) {
      negativeMonths += 1;
      firstNegative ??= point;
    }
  }
  const last = points.at(-1);
  return {
    endingCash: last?.cash ?? 0,
    lowestCash: lowest?.cash ?? 0,
    lowestCashMonth: lowest?.month ?? null,
    firstNegativeMonth: firstNegative?.month ?? null,
    negativeMonths,
    totalSaved: last?.saved ?? 0,
    averageNet: points.length ? Math.round(sumCents(points.map((p) => p.net)) / points.length) : 0,
  };
}
