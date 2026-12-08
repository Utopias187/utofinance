/**
 * Calendar dates are plain ISO strings (YYYY-MM-DD) with no time or zone.
 * Arithmetic runs on UTC day numbers so daylight-saving shifts never move a
 * payday or bill to a different day.
 */
export type ISODate = string;
/** Calendar month as YYYY-MM. */
export type MonthKey = string;

const MS_PER_DAY = 86_400_000;
const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidISODate(value: string): boolean {
  const match = ISO_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function parseISODate(value: ISODate): DateParts {
  const match = ISO_PATTERN.exec(value);
  if (!match || !isValidISODate(value)) throw new RangeError(`Invalid ISO date: ${value}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

export function formatISODate({ year, month, day }: DateParts): ISODate {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function toDayNumber(value: ISODate): number {
  const { year, month, day } = parseISODate(value);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

export function fromDayNumber(dayNumber: number): ISODate {
  const date = new Date(dayNumber * MS_PER_DAY);
  return formatISODate({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

export function addDays(value: ISODate, days: number): ISODate {
  return fromDayNumber(toDayNumber(value) + days);
}

export function diffInDays(from: ISODate, to: ISODate): number {
  return toDayNumber(to) - toDayNumber(from);
}

/** Months are indexed as year * 12 + (month - 1) for easy stepping. */
export function monthIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}

export function monthFromIndex(index: number): { year: number; month: number } {
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Day-of-month clamped to the month length, so the 31st falls on Feb 28/29. */
export function clampedDate(year: number, month: number, day: number): ISODate {
  return formatISODate({ year, month, day: Math.min(day, daysInMonth(year, month)) });
}

export function toMonthKey(value: ISODate): MonthKey {
  return value.slice(0, 7);
}

export function parseMonthKey(key: MonthKey): { year: number; month: number } {
  const match = MONTH_PATTERN.exec(key);
  if (!match) throw new RangeError(`Invalid month key: ${key}`);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new RangeError(`Invalid month key: ${key}`);
  return { year: Number(match[1]), month };
}

export function addMonthsToKey(key: MonthKey, months: number): MonthKey {
  const { year, month } = parseMonthKey(key);
  const next = monthFromIndex(monthIndex(year, month) + months);
  return `${pad(next.year, 4)}-${pad(next.month)}`;
}

export function monthRange(key: MonthKey): { start: ISODate; end: ISODate } {
  const { year, month } = parseMonthKey(key);
  return {
    start: formatISODate({ year, month, day: 1 }),
    end: formatISODate({ year, month, day: daysInMonth(year, month) }),
  };
}

export function monthsBetween(fromKey: MonthKey, toKey: MonthKey): number {
  const from = parseMonthKey(fromKey);
  const to = parseMonthKey(toKey);
  return monthIndex(to.year, to.month) - monthIndex(from.year, from.month);
}

/** 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(value: ISODate): number {
  return (((toDayNumber(value) + 4) % 7) + 7) % 7;
}

/** Today's date in the user's local time zone. */
export function localToday(now: Date = new Date()): ISODate {
  return formatISODate({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
}

const monthLabelFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortMonthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});
const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const longDateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const toUTCDate = (value: ISODate) => new Date(toDayNumber(value) * MS_PER_DAY);

export function formatMonthLabel(key: MonthKey, style: "long" | "short" = "long"): string {
  const date = toUTCDate(`${key}-01`);
  return (style === "long" ? monthLabelFormatter : shortMonthFormatter).format(date);
}

export function formatShortDate(value: ISODate): string {
  return shortDateFormatter.format(toUTCDate(value));
}

export function formatLongDate(value: ISODate): string {
  return longDateFormatter.format(toUTCDate(value));
}
