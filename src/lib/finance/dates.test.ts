import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonthsToKey,
  clampedDate,
  dayOfWeek,
  daysInMonth,
  diffInDays,
  formatMonthLabel,
  isValidISODate,
  localToday,
  monthRange,
  monthsBetween,
  parseISODate,
} from "./dates";

describe("dates", () => {
  it("knows month lengths including leap years", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it("validates ISO dates", () => {
    expect(isValidISODate("2026-02-28")).toBe(true);
    expect(isValidISODate("2026-02-29")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("2026-1-01")).toBe(false);
    expect(() => parseISODate("nope")).toThrow(RangeError);
  });

  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(diffInDays("2026-01-01", "2027-01-01")).toBe(365);
  });

  it("is unaffected by daylight-saving transitions", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(diffInDays("2026-03-01", "2026-04-01")).toBe(31);
  });

  it("steps months and clamps day-of-month", () => {
    expect(addMonthsToKey("2026-11", 3)).toBe("2027-02");
    expect(addMonthsToKey("2026-01", -1)).toBe("2025-12");
    expect(monthsBetween("2026-10", "2027-03")).toBe(5);
    expect(clampedDate(2026, 2, 31)).toBe("2026-02-28");
    expect(monthRange("2028-02")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
  });

  it("computes the day of the week", () => {
    expect(dayOfWeek("2024-01-01")).toBe(1); // Monday
    expect(dayOfWeek("2026-12-06")).toBe(0); // Sunday
    expect(dayOfWeek("1969-12-31")).toBe(3); // Wednesday, before the epoch
  });

  it("reads the local calendar date", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("formats month labels", () => {
    expect(formatMonthLabel("2026-07")).toBe("July 2026");
    expect(formatMonthLabel("2026-07", "short")).toBe("Jul 26");
  });
});
