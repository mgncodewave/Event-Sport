import { describe, expect, it } from "vitest";
import { formatFcfa, parseFcfa } from "@/lib/money";
import {
  dayAndMonth,
  daysUntil,
  formatDay,
  formatDayTime,
  formatTime,
  fromLibrevilleWallTime,
  isCalendarDate,
  isWallTime,
  librevilleDay,
  toLibrevilleWallTime,
} from "@/lib/dates";

describe("formatFcfa (RG-07)", () => {
  it("formats with a narrow no-break space and FCFA", () => {
    expect(formatFcfa(5000)).toBe("5 000 FCFA");
    expect(formatFcfa(1250000)).toBe("1 250 000 FCFA");
    expect(formatFcfa(0)).toBe("0 FCFA");
    expect(formatFcfa(-500)).toBe("-500 FCFA");
  });
  it("refuses decimals", () => {
    expect(() => formatFcfa(5000.5)).toThrow(RangeError);
  });
});

describe("parseFcfa", () => {
  it.each([
    ["5 000", 5000],
    ["5000 FCFA", 5000],
    ["5.000", 5000],
    ["5 000", 5000],
  ])("parses %s", (input, expected) => {
    expect(parseFcfa(input)).toBe(expected);
  });
  // "5000.50" must never become 500 050 FCFA (a dot only groups digits by three).
  it.each(["5000,50", "5000.50", "1.25", "12.34.567", "5.00", "-5", "abc", ""])("rejects %s", (input) => {
    expect(parseFcfa(input)).toBeNull();
  });
});

describe("dates (Africa/Libreville)", () => {
  it("validates calendar dates", () => {
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2026-02-29")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
  });

  it("converts a Libreville wall time to UTC (UTC+1)", () => {
    expect(fromLibrevilleWallTime("2026-12-05T09:00").toISOString()).toBe("2026-12-05T08:00:00.000Z");
  });

  it("gives the Libreville calendar day of an instant near midnight UTC", () => {
    expect(librevilleDay(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");
  });

  it("formats in French with the Libreville zone", () => {
    const instant = new Date("2026-12-05T08:00:00Z");
    expect(formatDay(instant, instant)).toBe("samedi 5 décembre");
    expect(formatDay(new Date("2027-05-07T08:00:00Z"), instant)).toBe("vendredi 7 mai 2027");
    expect(formatDayTime(instant)).toMatch(/^samedi 5 décembre (à )?09:00$/);
  });

  it("gives the day and short month in Libreville, even when UTC is still the day before", () => {
    expect(dayAndMonth(new Date("2026-12-04T23:30:00Z"))).toEqual({ day: "5", month: "déc." });
    expect(dayAndMonth(new Date("2027-03-01T08:00:00Z"))).toEqual({ day: "1", month: "mars" });
  });

  it("counts calendar days between two Libreville days, not 24-hour blocks", () => {
    const evening = new Date("2026-12-02T22:30:00Z"); // 23:30 in Libreville
    expect(daysUntil(new Date("2026-12-03T07:00:00Z"), evening)).toBe(1); // 08:00 next day: tomorrow
    expect(daysUntil(new Date("2026-12-02T22:45:00Z"), evening)).toBe(0);
    expect(daysUntil(new Date("2026-12-12T08:00:00Z"), evening)).toBe(10);
    expect(daysUntil(new Date("2026-12-01T08:00:00Z"), evening)).toBe(-1);
  });
});

describe("wall time (Libreville)", () => {
  it("round-trips wall time and instant", () => {
    const instant = fromLibrevilleWallTime("2026-12-05T09:30");
    expect(instant.toISOString()).toBe("2026-12-05T08:30:00.000Z");
    expect(toLibrevilleWallTime(instant)).toBe("2026-12-05T09:30");
    expect(toLibrevilleWallTime("2026-12-05T23:30:00Z")).toBe("2026-12-06T00:30");
  });

  it("rejects impossible wall times", () => {
    expect(isWallTime("2026-12-05T09:30")).toBe(true);
    for (const bad of ["2026-02-30T10:00", "2026-12-05T25:00", "2026-12-05", "05/12/2026 09:30", ""]) {
      expect(isWallTime(bad)).toBe(false);
    }
  });
});

describe("formatTime", () => {
  it("shows the Libreville wall time, whatever the machine time zone", () => {
    expect(formatTime(new Date("2026-12-05T08:00:00Z"))).toBe("09:00");
    expect(formatTime(new Date("2026-12-05T23:30:00Z"))).toBe("00:30");
  });
});
