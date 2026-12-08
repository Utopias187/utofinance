import { dayOfWeek, monthRange, addDays, diffInDays, type ISODate, type MonthKey } from "./dates";
import type { Cents } from "./money";
import { paycheckBreakdown } from "./income";
import { occurrencesBetween } from "./schedule";
import type { FinanceData } from "./types";

export interface CalendarEvent {
  key: string;
  date: ISODate;
  kind: "payday" | "bill";
  sourceId: string;
  label: string;
  /** Net pay for paydays, amount due for bills. */
  amountCents: Cents;
  autopay: boolean;
}

export function calendarEvents(
  data: Pick<FinanceData, "incomes" | "expenses">,
  from: ISODate,
  to: ISODate,
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const income of data.incomes) {
    const net = paycheckBreakdown(income).net;
    for (const date of occurrencesBetween(income, from, to)) {
      events.push({
        key: `${income.id}:${date}`,
        date,
        kind: "payday",
        sourceId: income.id,
        label: income.name,
        amountCents: net,
        autopay: false,
      });
    }
  }
  for (const expense of data.expenses) {
    for (const date of occurrencesBetween(expense, from, to)) {
      events.push({
        key: `${expense.id}:${date}`,
        date,
        kind: "bill",
        sourceId: expense.id,
        label: expense.name,
        amountCents: expense.amountCents,
        autopay: expense.autopay,
      });
    }
  }
  return events.sort(
    (a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || b.amountCents - a.amountCents,
  );
}

export function upcomingEvents(
  data: Pick<FinanceData, "incomes" | "expenses">,
  today: ISODate,
  days: number,
): CalendarEvent[] {
  return calendarEvents(data, today, addDays(today, days - 1));
}

export interface CalendarDay {
  date: ISODate;
  inMonth: boolean;
}

/** Full weeks covering the month, padded with days from adjacent months. */
export function monthGrid(month: MonthKey, weekStartsOn: 0 | 1): CalendarDay[][] {
  const { start, end } = monthRange(month);
  const leading = (dayOfWeek(start) - weekStartsOn + 7) % 7;
  const gridStart = addDays(start, -leading);
  const trailing = (weekStartsOn + 6 - dayOfWeek(end) + 7) % 7;
  const gridEnd = addDays(end, trailing);
  const totalDays = diffInDays(gridStart, gridEnd) + 1;

  const weeks: CalendarDay[][] = [];
  for (let index = 0; index < totalDays; index += 1) {
    const date = addDays(gridStart, index);
    if (index % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push({ date, inMonth: date >= start && date <= end });
  }
  return weeks;
}
