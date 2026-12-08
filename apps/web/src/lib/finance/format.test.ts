import { describe, expect, test } from "vitest";
import { bpsToInput, centsToInput, formatDate, formatDuration, formatMoney, formatMonth, formatPercent, parsePercent } from "./format";

describe("formatMoney", () => {
  test("formats cents in the chosen currency", () => {
    expect(formatMoney(123_456)).toBe("$1,234.56");
    expect(formatMoney(-500)).toBe("-$5.00");
    expect(formatMoney(100_000, "EUR")).toBe("€1,000.00");
  });
  test("signed values show a plus for gains", () => {
    expect(formatMoney(2_500, "USD", { signed: true })).toBe("+$25.00");
    expect(formatMoney(0, "USD", { signed: true })).toBe("$0.00");
  });
  test("compact values for chart axes", () => {
    expect(formatMoney(150_000_000, "USD", { compact: true })).toBe("$1.5M");
  });
});

describe("form input helpers", () => {
  test.each([
    [123_456, "1234.56"],
    [5, "0.05"],
    [-1_050, "-10.50"],
    [0, "0.00"],
  ])("centsToInput(%i) is %s", (cents, text) => expect(centsToInput(cents)).toBe(text));

  test("percent text round-trips through basis points", () => {
    expect(parsePercent("12.5")).toBe(1_250);
    expect(parsePercent("7%")).toBe(700);
    expect(parsePercent(".25")).toBe(25);
    expect(parsePercent("-3.1")).toBe(-310);
    expect(bpsToInput(1_250)).toBe("12.5");
  });

  test.each(["", "abc", "1.234", "1..2", "5 %%"])("parsePercent rejects %s", (text) => expect(parsePercent(text)).toBeNull());
});

describe("display formats", () => {
  test("percent with a placeholder for missing values", () => {
    expect(formatPercent(2_555)).toBe("25.6%");
    expect(formatPercent(null)).toBe("—");
  });
  test("months and dates ignore the local time zone", () => {
    expect(formatMonth("2026-03")).toBe("March 2026");
    expect(formatMonth("2026-03", "short")).toBe("Mar 2026");
    expect(formatDate("2026-12-01")).toBe("Dec 1");
  });
  test("durations", () => {
    expect(formatDuration(0)).toBe("Now");
    expect(formatDuration(14)).toBe("1 yr 2 mo");
    expect(formatDuration(24)).toBe("2 yr");
  });
});
