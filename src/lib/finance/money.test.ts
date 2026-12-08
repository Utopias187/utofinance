import { describe, expect, it } from "vitest";
import {
  applyRate,
  centsToInput,
  formatMoney,
  formatPercent,
  parseMoney,
  ratioBps,
  roundCents,
  sumCents,
} from "./money";

describe("roundCents", () => {
  it("rounds half away from zero", () => {
    expect(roundCents(0.5)).toBe(1);
    expect(roundCents(-0.5)).toBe(-1);
    expect(roundCents(2.4)).toBe(2);
    expect(roundCents(-2.6)).toBe(-3);
  });

  it("ignores binary floating-point noise", () => {
    // 1.005 * 100 evaluates to 100.49999999999999 in IEEE 754.
    expect(roundCents(1.005 * 100)).toBe(101);
    expect(roundCents(0.1 * 3 * 100)).toBe(30);
  });

  it("never returns negative zero or NaN", () => {
    expect(Object.is(roundCents(-0.2), 0)).toBe(true);
    expect(roundCents(Number.NaN)).toBe(0);
    expect(roundCents(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("parseMoney", () => {
  it.each([
    ["1,234.56", 123_456],
    ["$80", 8_000],
    ["12.5", 1_250],
    [".75", 75],
    ["0", 0],
    ["-12.34", -1_234],
    [" 1 000.10 ", 100_010],
    ["0.005", 1],
    ["0.004", 0],
    ["19.999", 2_000],
  ])("parses %s", (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(["", "-", ".", "abc", "1.2.3", "12a", "1e5", "99999999999999"])("rejects %s", (input) => {
    expect(parseMoney(input)).toBeNull();
  });
});

describe("conversions", () => {
  it("formats cents for inputs", () => {
    expect(centsToInput(123_456)).toBe("1234.56");
    expect(centsToInput(5)).toBe("0.05");
    expect(centsToInput(-1_050)).toBe("-10.50");
  });

  it("applies basis-point rates with rounding", () => {
    expect(applyRate(100_000, 750)).toBe(7_500);
    expect(applyRate(333, 5_000)).toBe(167);
    expect(applyRate(0, 2_200)).toBe(0);
  });

  it("computes ratios and handles a zero denominator", () => {
    expect(ratioBps(25, 100)).toBe(2_500);
    expect(ratioBps(10, 0)).toBeNull();
  });

  it("sums exactly", () => {
    expect(sumCents([10, 20, 30])).toBe(60);
    expect(sumCents([])).toBe(0);
  });
});

describe("formatting", () => {
  it("formats currency amounts", () => {
    expect(formatMoney(123_456)).toBe("$1,234.56");
    expect(formatMoney(-500)).toBe("-$5.00");
    expect(formatMoney(2_500, "USD", { signed: true })).toBe("+$25.00");
    expect(formatMoney(150_000_00, "USD", { compact: true })).toBe("$150K");
    expect(formatMoney(1_000, "EUR")).toBe("€10.00");
  });

  it("formats percentages", () => {
    expect(formatPercent(1_234)).toBe("12.3%");
    expect(formatPercent(null)).toBe("—");
  });
});
