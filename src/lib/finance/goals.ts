import { addMonthsToKey, monthsBetween, toMonthKey, type MonthKey } from "./dates";
import { ratioBps, type BasisPoints, type Cents } from "./money";
import { ceilCents, growOneMonth, monthlyRateFromAnnual } from "./growth";
import type { Goal, GoalKind } from "./types";

export const GOAL_KIND_LABELS: Record<GoalKind, string> = {
  emergency: "Emergency fund",
  purchase: "Major purchase",
  debt: "Debt payoff",
  travel: "Travel",
  education: "Education",
  other: "Other",
};

/** 50 years; anything slower is reported as unreachable. */
export const MAX_GOAL_MONTHS = 600;

export type GoalStatus = "complete" | "on-track" | "behind" | "no-deadline" | "stalled";

export interface GoalProjection {
  remaining: Cents;
  progressBps: BasisPoints;
  /** Months of contributions needed; 0 when already funded, null when never. */
  monthsToGoal: number | null;
  projectedMonth: MonthKey | null;
  monthsUntilDeadline: number | null;
  /** Monthly contribution that would reach the target by its deadline. */
  requiredMonthly: Cents | null;
  status: GoalStatus;
}

export function monthsToReach(
  saved: Cents,
  target: Cents,
  monthlyContribution: Cents,
  apyBps: BasisPoints,
): number | null {
  if (saved >= target) return 0;
  const rate = monthlyRateFromAnnual(apyBps);
  let balance = saved;
  for (let month = 1; month <= MAX_GOAL_MONTHS; month += 1) {
    balance = growOneMonth(balance, rate, monthlyContribution);
    if (balance >= target) return month;
  }
  return null;
}

/** Level monthly deposit that grows `saved` to `target` in `months` months (annuity formula). */
export function requiredMonthlyContribution(
  saved: Cents,
  target: Cents,
  months: number,
  apyBps: BasisPoints,
): Cents {
  const remaining = target - saved;
  if (remaining <= 0) return 0;
  if (months <= 0) return remaining;
  const rate = monthlyRateFromAnnual(apyBps);
  if (rate === 0) return ceilCents(remaining / months);
  const growth = Math.pow(1 + rate, months);
  let payment = Math.max(0, ceilCents(((target - saved * growth) * rate) / (growth - 1)));
  // Interest is rounded to the cent every month, which can leave the closed-form
  // payment a few cents short; nudge it up until the rounded schedule gets there.
  while (balanceAfter(saved, rate, payment, months) < target) payment += 1;
  return payment;
}

function balanceAfter(saved: Cents, monthlyRate: number, deposit: Cents, months: number): Cents {
  let balance = saved;
  for (let month = 0; month < months; month += 1) balance = growOneMonth(balance, monthlyRate, deposit);
  return balance;
}

export function projectGoal(goal: Goal, currentMonth: MonthKey): GoalProjection {
  const remaining = Math.max(0, goal.targetCents - goal.savedCents);
  const progressBps = Math.min(10_000, ratioBps(goal.savedCents, goal.targetCents) ?? 10_000);
  const monthsToGoal = monthsToReach(
    goal.savedCents,
    goal.targetCents,
    goal.monthlyContributionCents,
    goal.apyBps,
  );
  const projectedMonth = monthsToGoal === null ? null : addMonthsToKey(currentMonth, monthsToGoal);
  const monthsUntilDeadline = goal.targetDate
    ? monthsBetween(currentMonth, toMonthKey(goal.targetDate))
    : null;
  const requiredMonthly =
    monthsUntilDeadline === null
      ? null
      : requiredMonthlyContribution(goal.savedCents, goal.targetCents, monthsUntilDeadline, goal.apyBps);

  let status: GoalStatus;
  if (remaining === 0) status = "complete";
  else if (monthsToGoal === null) status = "stalled";
  else if (monthsUntilDeadline === null) status = "no-deadline";
  else status = monthsToGoal <= monthsUntilDeadline ? "on-track" : "behind";

  return {
    remaining,
    progressBps,
    monthsToGoal,
    projectedMonth,
    monthsUntilDeadline,
    requiredMonthly,
    status,
  };
}

export interface BalancePoint {
  month: MonthKey;
  balance: Cents;
}

export function goalBalanceSeries(goal: Goal, currentMonth: MonthKey, months: number): BalancePoint[] {
  const rate = monthlyRateFromAnnual(goal.apyBps);
  const points: BalancePoint[] = [{ month: currentMonth, balance: goal.savedCents }];
  let balance = goal.savedCents;
  for (let offset = 1; offset <= months; offset += 1) {
    balance = Math.min(goal.targetCents, growOneMonth(balance, rate, goal.monthlyContributionCents));
    points.push({ month: addMonthsToKey(currentMonth, offset), balance });
    if (balance >= goal.targetCents) break;
  }
  return points;
}
