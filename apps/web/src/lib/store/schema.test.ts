import { describe, expect, test } from "vitest";
import { expense, income, plan } from "@/test/fixtures";
import { ACCOUNT_TYPE_LABELS, CATEGORY_LABELS, DEDUCTION_KIND_LABELS, FREQUENCY_LABELS, GOAL_KIND_LABELS } from "@/lib/finance/labels";
import { ACCOUNT_TYPES, DEDUCTION_KINDS, EXPENSE_CATEGORIES, FREQUENCIES, GOAL_KINDS } from "@/lib/finance/types";
import { emptyData, hasAnyData } from "./defaults";
import { expenseSchema, financeDataSchema, firstIssue, goalSchema, incomeSchema, investmentSchema } from "./schema";

const issue = (result: { success: boolean; error?: Parameters<typeof firstIssue>[0] }) =>
  result.success || !result.error ? null : firstIssue(result.error);

describe("validation rules", () => {
  test("end dates cannot come before start dates", () => {
    expect(issue(expenseSchema.safeParse(expense({ endDate: "2025-12-31" })))).toBe(
      "End date must be on or after the start date (endDate)",
    );
    expect(incomeSchema.safeParse(income({ endDate: "2026-01-02" })).success).toBe(true);
  });

  test("dates must exist on the calendar", () => {
    expect(issue(incomeSchema.safeParse(income({ startDate: "2026-02-30" })))).toBe("Use a valid date (startDate)");
  });

  test("names are required and trimmed", () => {
    expect(issue(expenseSchema.safeParse(expense({ name: "   " })))).toBe("Name is required (name)");
  });

  test("amounts must be whole, non-negative cents", () => {
    expect(incomeSchema.safeParse(income({ grossCents: 10.5 })).success).toBe(false);
    expect(incomeSchema.safeParse(income({ grossCents: -1 })).success).toBe(false);
  });

  test("goals need a positive target", () => {
    const goal = { id: "g", name: "Car", kind: "purchase", targetCents: 0, savedCents: 0, monthlyContributionCents: 0, apyBps: 0 };
    expect(issue(goalSchema.safeParse(goal))).toBe("Target must be greater than zero (targetCents)");
  });

  test("allocations must add up to 100%", () => {
    const account = {
      id: "a",
      name: "IRA",
      type: "ira",
      balanceCents: 0,
      monthlyContributionCents: 0,
      fundedBy: "cash",
      employerMatchBps: 0,
      expectedReturnBps: -200,
      allocation: { stocks: 60, bonds: 30, cash: 5 },
    };
    expect(issue(investmentSchema.safeParse(account))).toBe("Allocation must add up to 100% (allocation)");
    expect(investmentSchema.safeParse({ ...account, allocation: { stocks: 60, bonds: 35, cash: 5 } }).success).toBe(true);
  });

  test("a whole plan with unknown fields still parses to the known shape", () => {
    const parsed = financeDataSchema.parse({ ...plan({ incomes: [income()] }), extra: true });
    expect(parsed).not.toHaveProperty("extra");
  });
});

describe("defaults and labels", () => {
  test("an empty plan has no data; any item counts", () => {
    expect(hasAnyData(emptyData())).toBe(false);
    expect(hasAnyData(plan({ budgets: [{ category: "dining", monthlyLimitCents: 0 }] }))).toBe(true);
  });

  test("every option has a label", () => {
    const pairs: [readonly string[], Record<string, string>][] = [
      [FREQUENCIES, FREQUENCY_LABELS],
      [EXPENSE_CATEGORIES, CATEGORY_LABELS],
      [DEDUCTION_KINDS, DEDUCTION_KIND_LABELS],
      [GOAL_KINDS, GOAL_KIND_LABELS],
      [ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS],
    ];
    for (const [values, labels] of pairs) {
      for (const value of values) expect(labels[value], value).toBeTruthy();
    }
  });
});
