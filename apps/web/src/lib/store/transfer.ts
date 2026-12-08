import type { ExpenseSummary, IncomeSummary } from "@/lib/engine/results";
import { centsToInput } from "@/lib/finance/format";
import type { FinanceData } from "@/lib/finance/types";
import { backupSchema, DATA_FORMAT_VERSION, firstIssue, type Backup } from "./schema";

/** 5 MB is far beyond any real plan and keeps a bad file from freezing the tab. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export function createBackup(data: FinanceData, exportedAt: Date): Backup {
  return { app: "utofinance", version: DATA_FORMAT_VERSION, exportedAt: exportedAt.toISOString(), data };
}

export type ImportResult = { ok: true; data: FinanceData } | { ok: false; error: string };

export function parseBackup(text: string): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: "The file is too large to be a UtoFinance backup." };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "The file is not valid JSON." };
  }
  const result = backupSchema.safeParse(raw);
  if (!result.success) return { ok: false, error: `This is not a valid UtoFinance backup: ${firstIssue(result.error)}` };
  return { ok: true, data: result.data.data };
}

/**
 * Escapes a CSV cell. Leading =, +, -, @ are prefixed with an apostrophe so
 * spreadsheet apps never evaluate imported text as a formula.
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const CSV_HEADER = ["type", "name", "category", "frequency", "amount", "monthly_average", "start_date", "end_date"];

export interface CsvSummaries {
  incomes: readonly IncomeSummary[];
  expenses: readonly ExpenseSummary[];
}

/**
 * A flat spreadsheet of income (net pay) and expense items. Monthly averages
 * come from the engine so the export matches what the app shows.
 */
export function toCsv(data: FinanceData, summaries: CsvSummaries): string {
  const incomeById = new Map(summaries.incomes.map((summary) => [summary.id, summary]));
  const expenseById = new Map(summaries.expenses.map((summary) => [summary.id, summary]));
  const rows: (string | number)[][] = [CSV_HEADER];
  for (const income of data.incomes) {
    const summary = incomeById.get(income.id);
    rows.push([
      "income",
      income.name,
      "net pay",
      income.frequency,
      centsToInput(summary?.paycheck.net ?? 0),
      centsToInput(summary?.monthly.net ?? 0),
      income.startDate,
      income.endDate ?? "",
    ]);
  }
  for (const expense of data.expenses) {
    rows.push([
      "expense",
      expense.name,
      expense.category,
      expense.frequency,
      centsToInput(expense.amountCents),
      centsToInput(expenseById.get(expense.id)?.monthly ?? 0),
      expense.startDate,
      expense.endDate ?? "",
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
