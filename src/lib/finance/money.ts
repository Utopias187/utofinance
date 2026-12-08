/** Whole cents. Every stored and computed amount is an integer number of cents. */
export type Cents = number;

/** Rates are stored in basis points: 1% = 100 bps. */
export type BasisPoints = number;

const BPS_PER_UNIT = 10_000;

/**
 * Rounds a fractional cent value half away from zero. The intermediate
 * rounding to 1e-6 strips binary floating-point noise (e.g. 0.49999999)
 * before the final rounding decision.
 */
export function roundCents(value: number): Cents {
  if (!Number.isFinite(value)) return 0;
  const cleaned = Math.round(Math.abs(value) * 1e6) / 1e6;
  const rounded = Math.sign(value) * Math.round(cleaned);
  return rounded === 0 ? 0 : rounded;
}

export function sumCents(values: readonly Cents[]): Cents {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

export function applyRate(amount: Cents, rate: BasisPoints): Cents {
  return roundCents((amount * rate) / BPS_PER_UNIT);
}

export function bpsToDecimal(rate: BasisPoints): number {
  return rate / BPS_PER_UNIT;
}

export function percentToBps(percent: number): BasisPoints {
  return Math.round(percent * 100);
}

export function bpsToPercent(rate: BasisPoints): number {
  return rate / 100;
}

/** Ratio of two amounts in basis points, or null when the denominator is zero. */
export function ratioBps(part: Cents, whole: Cents): BasisPoints | null {
  if (whole === 0) return null;
  return Math.round((part / whole) * BPS_PER_UNIT);
}

const MONEY_PATTERN = /^(-)?(\d*)(?:\.(\d*))?$/;

/**
 * Parses user-entered money ("1,234.56", "$80", "-12.5") into cents using
 * string arithmetic so values never pass through a lossy float multiply.
 * Returns null for anything that is not a plain decimal amount.
 */
export function parseMoney(input: string): Cents | null {
  const normalized = input.trim().replace(/[\s,$€£]/g, "");
  if (normalized === "" || normalized === "-" || normalized === ".") return null;
  const match = MONEY_PATTERN.exec(normalized);
  if (!match) return null;
  const [, sign, wholePart = "", fractionPart = ""] = match;
  if (wholePart === "" && fractionPart === "") return null;
  if (wholePart.length > 13) return null;

  const whole = Number(wholePart || "0");
  const padded = (fractionPart + "000").slice(0, 3);
  let cents = whole * 100 + Number(padded.slice(0, 2));
  if (Number(padded[2]) >= 5) cents += 1;
  if (cents === 0) return 0;
  return sign ? -cents : cents;
}

/** Plain decimal string for form inputs, e.g. 123456 -> "1234.56". */
export function centsToInput(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export const SUPPORTED_CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "NZD",
  "CHF",
  "MXN",
  "INR",
] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: CurrencyCode, compact: boolean, signed: boolean) {
  const key = `${currency}|${compact}|${signed}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      maximumFractionDigits: compact ? 1 : 2,
      minimumFractionDigits: compact ? 0 : 2,
      signDisplay: signed ? "exceptZero" : "auto",
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export interface FormatMoneyOptions {
  compact?: boolean;
  signed?: boolean;
}

export function formatMoney(
  cents: Cents,
  currency: CurrencyCode = "USD",
  options: FormatMoneyOptions = {},
): string {
  const formatter = getFormatter(currency, options.compact ?? false, options.signed ?? false);
  return formatter.format(cents / 100);
}

export function formatPercent(rate: BasisPoints | null, fractionDigits = 1): string {
  if (rate === null) return "—";
  return `${(rate / 100).toFixed(fractionDigits)}%`;
}
