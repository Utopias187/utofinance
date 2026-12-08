import { describe, expect, it } from "vitest";
import {
  annualize,
  convertAmount,
  isActiveInMonth,
  monthlyEquivalent,
  nextOccurrence,
  occurrencesBetween,
  occurrencesInMonth,
} from "./schedule";

describe("frequency conversion", () => {
  it.each([
    ["weekly", 100_000, 433_333],
    ["biweekly", 200_000, 433_333],
    ["semimonthly", 200_000, 400_000],
    ["monthly", 400_000, 400_000],
    ["quarterly", 300_000, 100_000],
    ["annual", 6_000_000, 500_000],
  ] as const)("converts %s pay to a monthly average", (frequency, amount, monthly) => {
    expect(monthlyEquivalent(amount, frequency)).toBe(monthly);
  });

  it("annualizes with payroll period counts", () => {
    expect(annualize(100_000, "weekly")).toBe(5_200_000);
    expect(annualize(100_000, "biweekly")).toBe(2_600_000);
    expect(annualize(100_000, "semimonthly")).toBe(2_400_000);
    expect(annualize(100_000, "once")).toBe(0);
    expect(monthlyEquivalent(100_000, "once")).toBe(0);
  });

  it("converts between pay frequencies", () => {
    expect(convertAmount(100_000, "weekly", "biweekly")).toBe(200_000);
    expect(convertAmount(6_000_000, "annual", "semimonthly")).toBe(250_000);
    expect(convertAmount(100, "monthly", "weekly")).toBe(23);
  });
});

describe("occurrences", () => {
  it("steps biweekly from the anchor date", () => {
    const schedule = { frequency: "biweekly", startDate: "2026-01-02" } as const;
    expect(occurrencesInMonth(schedule, "2026-01")).toEqual(["2026-01-02", "2026-01-16", "2026-01-30"]);
    expect(occurrencesInMonth(schedule, "2026-02")).toEqual(["2026-02-13", "2026-02-27"]);
    expect(occurrencesInMonth(schedule, "2025-12")).toEqual([]);
  });

  it("steps weekly and finds five-paycheck months", () => {
    const schedule = { frequency: "weekly", startDate: "2026-01-02" } as const;
    expect(occurrencesInMonth(schedule, "2026-05")).toHaveLength(5);
    expect(occurrencesInMonth(schedule, "2026-06")).toHaveLength(4);
  });

  it("pays semimonthly on the 15th and the last day", () => {
    const schedule = { frequency: "semimonthly", startDate: "2026-01-01" } as const;
    expect(occurrencesInMonth(schedule, "2028-02")).toEqual(["2028-02-15", "2028-02-29"]);
    expect(occurrencesInMonth(schedule, "2026-04")).toEqual(["2026-04-15", "2026-04-30"]);
  });

  it("skips semimonthly dates before the start date", () => {
    const schedule = { frequency: "semimonthly", startDate: "2026-03-20" } as const;
    expect(occurrencesInMonth(schedule, "2026-03")).toEqual(["2026-03-31"]);
  });

  it("clamps monthly dates to short months", () => {
    const schedule = { frequency: "monthly", startDate: "2026-01-31" } as const;
    expect(occurrencesBetween(schedule, "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("supports quarterly and annual schedules", () => {
    const quarterly = { frequency: "quarterly", startDate: "2026-02-10" } as const;
    expect(occurrencesBetween(quarterly, "2026-01-01", "2026-12-31")).toEqual([
      "2026-02-10",
      "2026-05-10",
      "2026-08-10",
      "2026-11-10",
    ]);
    const annual = { frequency: "annual", startDate: "2024-02-29" } as const;
    expect(occurrencesBetween(annual, "2025-01-01", "2028-12-31")).toEqual([
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
      "2028-02-29",
    ]);
  });

  it("honors one-time dates and end dates", () => {
    const once = { frequency: "once", startDate: "2026-06-15" } as const;
    expect(occurrencesInMonth(once, "2026-06")).toEqual(["2026-06-15"]);
    expect(occurrencesInMonth(once, "2026-07")).toEqual([]);
    expect(occurrencesBetween(once, "2026-06-16", "2026-12-31")).toEqual([]);

    const ending = { frequency: "monthly", startDate: "2026-01-05", endDate: "2026-03-04" } as const;
    expect(occurrencesBetween(ending, "2026-01-01", "2026-12-31")).toEqual(["2026-01-05", "2026-02-05"]);
    expect(isActiveInMonth(ending, "2026-03")).toBe(true);
    expect(isActiveInMonth(ending, "2026-04")).toBe(false);
  });

  it("finds the next occurrence", () => {
    const schedule = { frequency: "monthly", startDate: "2026-01-20" } as const;
    expect(nextOccurrence(schedule, "2026-03-21")).toBe("2026-04-20");
    expect(nextOccurrence({ frequency: "once", startDate: "2026-01-01" }, "2026-02-01")).toBeNull();
  });
});
