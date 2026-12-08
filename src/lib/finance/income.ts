import { addMonthsToKey, type MonthKey } from "./dates";
import { applyRate, roundCents, sumCents, type Cents } from "./money";
import { annualize, isRecurring, occurrencesInMonth, PERIODS_PER_YEAR } from "./schedule";
import {
  DEDUCTION_KINDS,
  type Deduction,
  type DeductionKind,
  type IncomeSource,
  type RecurringFrequency,
} from "./types";

export function deductionPerPaycheck(deduction: Deduction, grossCents: Cents): Cents {
  return deduction.amount.type === "fixed"
    ? deduction.amount.amountCents
    : applyRate(grossCents, deduction.amount.rateBps);
}

export type DeductionTotals = Record<DeductionKind, Cents>;

function emptyDeductionTotals(): DeductionTotals {
  return { tax: 0, retirement: 0, insurance: 0, other: 0 };
}

export interface PaycheckBreakdown {
  gross: Cents;
  deductions: DeductionTotals;
  totalDeductions: Cents;
  net: Cents;
}

export function paycheckBreakdown(source: IncomeSource): PaycheckBreakdown {
  const deductions = emptyDeductionTotals();
  for (const deduction of source.deductions) {
    deductions[deduction.kind] += deductionPerPaycheck(deduction, source.grossCents);
  }
  const totalDeductions = sumCents(Object.values(deductions));
  return {
    gross: source.grossCents,
    deductions,
    totalDeductions,
    net: source.grossCents - totalDeductions,
  };
}

/**
 * Average monthly figures for a recurring source. Each component is rounded
 * from its annual total, and net is derived from the rounded parts so the
 * displayed numbers always add up.
 */
export function monthlyIncomeBreakdown(source: IncomeSource): PaycheckBreakdown {
  if (!isRecurring(source.frequency)) {
    return { gross: 0, deductions: emptyDeductionTotals(), totalDeductions: 0, net: 0 };
  }
  const perPaycheck = paycheckBreakdown(source);
  const toMonthly = (amount: Cents) => roundCents(annualize(amount, source.frequency) / 12);
  const deductions = emptyDeductionTotals();
  for (const kind of DEDUCTION_KINDS) deductions[kind] = toMonthly(perPaycheck.deductions[kind]);
  const gross = toMonthly(perPaycheck.gross);
  const totalDeductions = sumCents(Object.values(deductions));
  return { gross, deductions, totalDeductions, net: gross - totalDeductions };
}

export function combineBreakdowns(breakdowns: readonly PaycheckBreakdown[]): PaycheckBreakdown {
  const deductions = emptyDeductionTotals();
  let gross = 0;
  for (const breakdown of breakdowns) {
    gross += breakdown.gross;
    for (const kind of DEDUCTION_KINDS) deductions[kind] += breakdown.deductions[kind];
  }
  const totalDeductions = sumCents(Object.values(deductions));
  return { gross, deductions, totalDeductions, net: gross - totalDeductions };
}

export function totalMonthlyIncome(sources: readonly IncomeSource[]): PaycheckBreakdown {
  return combineBreakdowns(sources.map(monthlyIncomeBreakdown));
}

export interface MonthIncome {
  paychecks: number;
  gross: Cents;
  net: Cents;
  deductions: DeductionTotals;
}

/** Actual income received in a calendar month, counting each paycheck date. */
export function incomeForMonth(sources: readonly IncomeSource[], month: MonthKey): MonthIncome {
  const deductions = emptyDeductionTotals();
  let paychecks = 0;
  let gross = 0;
  for (const source of sources) {
    const count = occurrencesInMonth(source, month).length;
    if (count === 0) continue;
    const perPaycheck = paycheckBreakdown(source);
    paychecks += count;
    gross += perPaycheck.gross * count;
    for (const kind of DEDUCTION_KINDS) deductions[kind] += perPaycheck.deductions[kind] * count;
  }
  const totalDeductions = sumCents(Object.values(deductions));
  return { paychecks, gross, net: gross - totalDeductions, deductions };
}

/** Paychecks a weekly or biweekly earner gets in most months. */
const TYPICAL_PAYCHECKS_PER_MONTH: Partial<Record<RecurringFrequency, number>> = {
  weekly: 4,
  biweekly: 2,
};

export interface ExtraPaycheckMonth {
  month: MonthKey;
  paychecks: number;
  extraNet: Cents;
}

/**
 * Months in the next `months` months where a weekly or biweekly source pays
 * more often than usual (5 weekly or 3 biweekly paychecks).
 */
export function extraPaycheckMonths(
  source: IncomeSource,
  fromMonth: MonthKey,
  months = 12,
): ExtraPaycheckMonth[] {
  const typical = isRecurring(source.frequency) ? TYPICAL_PAYCHECKS_PER_MONTH[source.frequency] : undefined;
  if (typical === undefined) return [];
  const net = paycheckBreakdown(source).net;
  const result: ExtraPaycheckMonth[] = [];
  for (let offset = 0; offset < months; offset += 1) {
    const month = addMonthsToKey(fromMonth, offset);
    const paychecks = occurrencesInMonth(source, month).length;
    if (paychecks > typical) result.push({ month, paychecks, extraNet: (paychecks - typical) * net });
  }
  return result;
}

export function paychecksPerYear(source: IncomeSource): number {
  return isRecurring(source.frequency) ? PERIODS_PER_YEAR[source.frequency] : 1;
}
