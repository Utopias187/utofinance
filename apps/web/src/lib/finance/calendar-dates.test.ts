import { describe, expect, test } from "vitest";
import { addDays, addMonths, isValidISODate, localToday, monthBounds, monthGrid, toMonthKey, weekday } from "./calendar-dates";

describe("calendar dates", () => {
  test("validates real calendar dates, including leap days", () => {
    expect(isValidISODate("2028-02-29")).toBe(true);
    expect(isValidISODate("2026-02-29")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("26-01-01")).toBe(false);
  });
  test("local today uses the calendar date, not UTC", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
  test("adds days across month and year ends", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  test("adds months across years", () => {
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(toMonthKey("2026-07-19")).toBe("2026-07");
  });
  test("month bounds handle short months", () => {
    expect(monthBounds("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
  });
  test("month grid is whole weeks starting on the chosen day", () => {
    for (const weekStartsOn of [0, 1] as const) {
      const weeks = monthGrid("2026-03", weekStartsOn);
      expect(weeks.every((week) => week.length === 7)).toBe(true);
      expect(weekday(weeks[0][0].date)).toBe(weekStartsOn);
      expect(weeks.flat().filter((d) => d.inMonth)).toHaveLength(31);
    }
  });
});
