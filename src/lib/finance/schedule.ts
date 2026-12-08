import {
  clampedDate,
  daysInMonth,
  fromDayNumber,
  monthFromIndex,
  monthIndex,
  monthRange,
  parseISODate,
  toDayNumber,
  type ISODate,
  type MonthKey,
} from "./dates";
import { roundCents, type Cents } from "./money";
import type { Frequency, RecurringFrequency, Schedule } from "./types";

/** Standard payroll conventions: 52 weeks, 26 biweekly and 24 semimonthly periods a year. */
export const PERIODS_PER_YEAR: Record<RecurringFrequency, number> = {
  weekly: 52,
  biweekly: 26,
  semimonthly: 24,
  monthly: 12,
  quarterly: 4,
  annual: 1,
};

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  semimonthly: "Twice a month",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Yearly",
  once: "One time",
};

export const SEMIMONTHLY_PAY_DAY = 15;

export function isRecurring(frequency: Frequency): frequency is RecurringFrequency {
  return frequency !== "once";
}

/** Annual total of a recurring amount; one-time amounts are not annualized. */
export function annualize(amount: Cents, frequency: Frequency): Cents {
  return isRecurring(frequency) ? amount * PERIODS_PER_YEAR[frequency] : 0;
}

/** Average monthly amount of a recurring item (annual total / 12). */
export function monthlyEquivalent(amount: Cents, frequency: Frequency): Cents {
  return roundCents(annualize(amount, frequency) / 12);
}

/** Converts a per-period amount from one frequency to another through its annual total. */
export function convertAmount(amount: Cents, from: RecurringFrequency, to: RecurringFrequency): Cents {
  return roundCents((amount * PERIODS_PER_YEAR[from]) / PERIODS_PER_YEAR[to]);
}

function maxDate(a: ISODate, b: ISODate): ISODate {
  return a > b ? a : b;
}

function minDate(a: ISODate, b: ISODate): ISODate {
  return a < b ? a : b;
}

function dayStepOccurrences(start: ISODate, step: number, from: ISODate, to: ISODate): ISODate[] {
  const anchor = toDayNumber(start);
  const fromDay = toDayNumber(from);
  const toDay = toDayNumber(to);
  const skipped = Math.max(0, Math.ceil((fromDay - anchor) / step));
  const result: ISODate[] = [];
  for (let day = anchor + skipped * step; day <= toDay; day += step) {
    result.push(fromDayNumber(day));
  }
  return result;
}

function monthStepOccurrences(start: ISODate, stepMonths: number, from: ISODate, to: ISODate): ISODate[] {
  const anchor = parseISODate(start);
  const anchorIndex = monthIndex(anchor.year, anchor.month);
  const fromParts = parseISODate(from);
  const toParts = parseISODate(to);
  const firstIndex = monthIndex(fromParts.year, fromParts.month);
  const lastIndex = monthIndex(toParts.year, toParts.month);
  const offset = Math.max(0, Math.ceil((firstIndex - anchorIndex) / stepMonths));

  const result: ISODate[] = [];
  for (let index = anchorIndex + offset * stepMonths; index <= lastIndex; index += stepMonths) {
    const { year, month } = monthFromIndex(index);
    const date = clampedDate(year, month, anchor.day);
    if (date >= from && date <= to) result.push(date);
  }
  return result;
}

/** Semimonthly pay lands on the 15th and the last day of every month. */
function semimonthlyOccurrences(from: ISODate, to: ISODate): ISODate[] {
  const fromParts = parseISODate(from);
  const toParts = parseISODate(to);
  const result: ISODate[] = [];
  for (
    let index = monthIndex(fromParts.year, fromParts.month);
    index <= monthIndex(toParts.year, toParts.month);
    index += 1
  ) {
    const { year, month } = monthFromIndex(index);
    for (const day of [SEMIMONTHLY_PAY_DAY, daysInMonth(year, month)]) {
      const date = clampedDate(year, month, day);
      if (date >= from && date <= to) result.push(date);
    }
  }
  return result;
}

/** Every date in [from, to] (inclusive) on which the schedule occurs. */
export function occurrencesBetween(schedule: Schedule, from: ISODate, to: ISODate): ISODate[] {
  const rangeStart = maxDate(from, schedule.startDate);
  const rangeEnd = schedule.endDate ? minDate(to, schedule.endDate) : to;
  if (rangeStart > rangeEnd) return [];

  switch (schedule.frequency) {
    case "once":
      return schedule.startDate >= from && schedule.startDate <= rangeEnd ? [schedule.startDate] : [];
    case "weekly":
      return dayStepOccurrences(schedule.startDate, 7, rangeStart, rangeEnd);
    case "biweekly":
      return dayStepOccurrences(schedule.startDate, 14, rangeStart, rangeEnd);
    case "semimonthly":
      return semimonthlyOccurrences(rangeStart, rangeEnd);
    case "monthly":
      return monthStepOccurrences(schedule.startDate, 1, rangeStart, rangeEnd);
    case "quarterly":
      return monthStepOccurrences(schedule.startDate, 3, rangeStart, rangeEnd);
    case "annual":
      return monthStepOccurrences(schedule.startDate, 12, rangeStart, rangeEnd);
  }
}

export function occurrencesInMonth(schedule: Schedule, month: MonthKey): ISODate[] {
  const { start, end } = monthRange(month);
  return occurrencesBetween(schedule, start, end);
}

/** Whether the schedule is active (has started and not ended) at any point in the month. */
export function isActiveInMonth(schedule: Schedule, month: MonthKey): boolean {
  const { start, end } = monthRange(month);
  if (schedule.startDate > end) return false;
  return !schedule.endDate || schedule.endDate >= start;
}

export function nextOccurrence(schedule: Schedule, onOrAfter: ISODate, searchDays = 400): ISODate | null {
  const limit = fromDayNumber(toDayNumber(onOrAfter) + searchDays);
  return occurrencesBetween(schedule, onOrAfter, limit)[0] ?? null;
}
