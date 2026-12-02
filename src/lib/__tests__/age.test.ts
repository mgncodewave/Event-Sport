import { describe, expect, it } from "vitest";
import { ageAt, isMinor, matchingBands, referenceDate } from "@/lib/age";
import { ageCases } from "@/lib/age.cases";
import { toCalendarDate } from "@/lib/dates";

const d = toCalendarDate;

describe("ageAt", () => {
  it.each(ageCases)("$label", ({ birth, reference, calculation, expected }) => {
    expect(ageAt(d(birth), d(reference), calculation)).toBe(expected);
  });

  it("refuses a reference date before birth", () => {
    expect(() => ageAt(d("2020-01-02"), d("2020-01-01"), "completed_years")).toThrow(RangeError);
  });
});

describe("referenceDate", () => {
  it("uses the first match day", () => {
    expect(referenceDate("first_match", d("2026-12-05"))).toBe("2026-12-05");
  });
  it("uses 1 January of the event year", () => {
    expect(referenceDate("jan_1", d("2026-12-05"))).toBe("2026-01-01");
  });
});

describe("isMinor (RG-02, D-006)", () => {
  it("is a minor at 17 years 364 days", () => {
    expect(isMinor(d("2008-12-06"), d("2026-12-05"))).toBe(true);
  });
  it("is an adult on the 18th birthday", () => {
    expect(isMinor(d("2008-12-05"), d("2026-12-05"))).toBe(false);
  });
  it("ignores the birth-year mode: a 17-year-old born the same year as an 18-year-old stays a minor", () => {
    expect(isMinor(d("2008-12-31"), d("2026-06-01"))).toBe(true);
  });
});

describe("matchingBands", () => {
  const bands = [
    { id: "u16-u18", ageMin: 15, ageMax: 17 },
    { id: "u19-u23", ageMin: 18, ageMax: 22 },
    { id: "seniors", ageMin: 23, ageMax: null },
  ];
  it("matches inclusive bounds", () => {
    expect(matchingBands(17, bands).map((b) => b.id)).toEqual(["u16-u18"]);
    expect(matchingBands(18, bands).map((b) => b.id)).toEqual(["u19-u23"]);
    expect(matchingBands(40, bands).map((b) => b.id)).toEqual(["seniors"]);
  });
  it("returns no band when the age is out of every range", () => {
    expect(matchingBands(4, bands)).toEqual([]);
  });
});
