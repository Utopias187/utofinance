import { z } from "zod";
import { isValidISODate } from "@/lib/finance/calendar-dates";
import {
  ACCOUNT_TYPES,
  DEDUCTION_KINDS,
  EXPENSE_CATEGORIES,
  FREQUENCIES,
  GOAL_KINDS,
  SUPPORTED_CURRENCIES,
  type FinanceData,
} from "@/lib/finance/types";

/** Ten billion dollars; a sanity ceiling that keeps sums well inside safe integers. */
export const MAX_AMOUNT_CENTS = 1_000_000_000_000;

const cents = z.number().int().min(0).max(MAX_AMOUNT_CENTS);
const signedCents = z.number().int().min(-MAX_AMOUNT_CENTS).max(MAX_AMOUNT_CENTS);
const rateBps = z.number().int().min(0).max(100_000);
const signedRateBps = z.number().int().min(-10_000).max(100_000);
const id = z.string().min(1).max(64);
const name = z.string().trim().min(1, "Name is required").max(80);
const isoDate = z.string().refine(isValidISODate, "Use a valid date");

const scheduleFields = {
  frequency: z.enum(FREQUENCIES),
  startDate: isoDate,
  endDate: isoDate.optional(),
};

const withValidEndDate = <T extends { startDate: string; endDate?: string }>(value: T) =>
  !value.endDate || value.endDate >= value.startDate;
const endDateMessage = { message: "End date must be on or after the start date", path: ["endDate"] };

export const deductionSchema = z.object({
  id,
  name,
  kind: z.enum(DEDUCTION_KINDS),
  amount: z.discriminatedUnion("type", [
    z.object({ type: z.literal("fixed"), amountCents: cents }),
    z.object({ type: z.literal("percent"), rateBps: z.number().int().min(0).max(10_000) }),
  ]),
});

export const incomeSchema = z
  .object({
    id,
    name,
    grossCents: cents,
    deductions: z.array(deductionSchema).max(20),
    ...scheduleFields,
  })
  .refine(withValidEndDate, endDateMessage);

export const expenseSchema = z
  .object({
    id,
    name,
    amountCents: cents,
    category: z.enum(EXPENSE_CATEGORIES),
    essential: z.boolean(),
    autopay: z.boolean(),
    ...scheduleFields,
  })
  .refine(withValidEndDate, endDateMessage);

export const budgetSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  monthlyLimitCents: cents,
});

export const goalSchema = z.object({
  id,
  name,
  kind: z.enum(GOAL_KINDS),
  targetCents: cents.min(1, "Target must be greater than zero"),
  savedCents: cents,
  monthlyContributionCents: cents,
  targetDate: isoDate.optional(),
  apyBps: rateBps,
});

const percentPart = z.number().int().min(0).max(100);

export const investmentSchema = z.object({
  id,
  name,
  type: z.enum(ACCOUNT_TYPES),
  balanceCents: cents,
  monthlyContributionCents: cents,
  fundedBy: z.enum(["paycheck", "cash"]),
  employerMatchBps: rateBps,
  expectedReturnBps: signedRateBps,
  allocation: z
    .object({ stocks: percentPart, bonds: percentPart, cash: percentPart })
    .refine((value) => value.stocks + value.bonds + value.cash === 100, "Allocation must add up to 100%"),
});

export const scenarioSchema = z.object({
  id,
  name,
  horizonMonths: z.number().int().min(1).max(120),
  incomeChangeBps: signedRateBps,
  expenseChangeBps: signedRateBps,
  extraMonthlyExpenseCents: cents,
  extraMonthlySavingsCents: cents,
  incomeInterruption: z
    .object({ startOffset: z.number().int().min(0).max(119), months: z.number().int().min(1).max(120) })
    .nullable(),
  events: z
    .array(
      z.object({
        id,
        label: name,
        monthOffset: z.number().int().min(0).max(119),
        amountCents: signedCents,
      }),
    )
    .max(50),
});

export const settingsSchema = z.object({
  currency: z.enum(SUPPORTED_CURRENCIES),
  startingBalanceCents: signedCents,
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
});

const MAX_ITEMS = 500;

export const financeDataSchema = z.object({
  incomes: z.array(incomeSchema).max(MAX_ITEMS),
  expenses: z.array(expenseSchema).max(MAX_ITEMS),
  budgets: z.array(budgetSchema).max(EXPENSE_CATEGORIES.length),
  goals: z.array(goalSchema).max(MAX_ITEMS),
  investments: z.array(investmentSchema).max(MAX_ITEMS),
  scenarios: z.array(scenarioSchema).max(MAX_ITEMS),
  settings: settingsSchema,
}) satisfies z.ZodType<FinanceData>;

export const DATA_FORMAT_VERSION = 1;

export const backupSchema = z.object({
  app: z.literal("utofinance"),
  version: z.literal(DATA_FORMAT_VERSION),
  exportedAt: z.string(),
  data: financeDataSchema,
});

export type Backup = z.infer<typeof backupSchema>;

/** First validation message, phrased for people rather than developers. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "The data is invalid.";
  const path = issue.path.join(".");
  return path ? `${issue.message} (${path})` : issue.message;
}
