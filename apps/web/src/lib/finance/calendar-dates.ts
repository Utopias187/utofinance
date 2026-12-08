/**
 * Calendar navigation for the UI (today, month paging, grid layout).
 * Financial date logic such as pay schedules lives in the Rust engine.
 */
import type { ISODate, MonthKey } from "./types";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isValidISODate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const toUTC = (date: ISODate) => Date.parse(`${date}T00:00:00Z`);
const fromUTC = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

/** Today's date in the user's own time zone. */
export function localToday(now: Date = new Date()): ISODate {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUTC(toUTC(date) + days * DAY_MS);
}

export function toMonthKey(date: ISODate): MonthKey {
  return date.slice(0, 7);
}

export function addMonths(month: MonthKey, months: number): MonthKey {
  const [year, monthNumber] = month.split("-").map(Number);
  const index = year * 12 + monthNumber - 1 + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function monthBounds(month: MonthKey): { start: ISODate; end: ISODate } {
  const start = `${month}-01`;
  return { start, end: addDays(`${addMonths(month, 1)}-01`, -1) };
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(date: ISODate): number {
  return new Date(toUTC(date)).getUTCDay();
}

export interface GridDay {
  date: ISODate;
  inMonth: boolean;
}

/** Whole weeks covering the month, padded with days from the neighbouring months. */
export function monthGrid(month: MonthKey, weekStartsOn: 0 | 1): GridDay[][] {
  const { start, end } = monthBounds(month);
  const gridStart = addDays(start, -((weekday(start) - weekStartsOn + 7) % 7));
  const gridEnd = addDays(end, (weekStartsOn + 6 - weekday(end) + 7) % 7);
  const weeks: GridDay[][] = [];
  for (let date = gridStart; date <= gridEnd; date = addDays(date, 1)) {
    if (weekday(date) === weekStartsOn) weeks.push([]);
    weeks[weeks.length - 1].push({ date, inMonth: date >= start && date <= end });
  }
  return weeks;
}
