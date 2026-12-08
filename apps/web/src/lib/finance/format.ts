/**
 * Presentation only: turning engine output (cents, basis points, ISO dates)
 * into text. No arithmetic on money happens here beyond placing the decimal point.
 */
import type { BasisPoints, Cents, CurrencyCode, ISODate, MonthKey } from "./types";

const moneyFormatters = new Map<string, Intl.NumberFormat>();

export interface FormatMoneyOptions {
  compact?: boolean;
  signed?: boolean;
}

export function formatMoney(cents: Cents, currency: CurrencyCode = "USD", options: FormatMoneyOptions = {}): string {
  const compact = options.compact ?? false;
  const signed = options.signed ?? false;
  const key = `${currency}|${compact}|${signed}`;
  let formatter = moneyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      minimumFractionDigits: compact ? 0 : 2,
      maximumFractionDigits: compact ? 1 : 2,
      signDisplay: signed ? "exceptZero" : "auto",
    });
    moneyFormatters.set(key, formatter);
  }
  return formatter.format(cents / 100);
}

export function formatPercent(rate: BasisPoints | null, fractionDigits = 1): string {
  return rate === null ? "—" : `${(rate / 100).toFixed(fractionDigits)}%`;
}

/** Decimal text for form fields: 123456 -> "1234.56". */
export function centsToInput(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Basis points as an editable percentage: 1250 -> "12.5". */
export function bpsToInput(rate: BasisPoints): string {
  return String(rate / 100);
}

/** Parses a typed percentage (up to two decimals) into basis points, or null. */
export function parsePercent(input: string): BasisPoints | null {
  const text = input.trim().replace(/%$/, "");
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const negative = text.startsWith("-");
  const [whole, fraction = ""] = text.replace("-", "").split(".");
  const bps = Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
  return negative && bps !== 0 ? -bps : bps;
}

const utc = (date: ISODate) => new Date(`${date}T00:00:00Z`);
const dateFormatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });

const monthLong = dateFormatter({ month: "long", year: "numeric" });
const monthShort = dateFormatter({ month: "short", year: "numeric" });
const monthName = dateFormatter({ month: "short" });
const dayShort = dateFormatter({ month: "short", day: "numeric" });
const dayLong = dateFormatter({ weekday: "short", month: "short", day: "numeric", year: "numeric" });

export function formatMonth(month: MonthKey, style: "long" | "short" | "name" = "long"): string {
  const formatter = style === "long" ? monthLong : style === "short" ? monthShort : monthName;
  return formatter.format(utc(`${month}-01`));
}

export function formatDate(date: ISODate, style: "short" | "long" = "short"): string {
  return (style === "short" ? dayShort : dayLong).format(utc(date));
}

export function formatDuration(months: number): string {
  if (months <= 0) return "Now";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years} yr` : "", rest ? `${rest} mo` : ""].filter(Boolean).join(" ");
}
