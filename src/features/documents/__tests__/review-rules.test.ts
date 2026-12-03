import { describe, expect, it } from "vitest";
import {
  applyQueueFilter,
  checklistDone,
  compareReadDate,
  parseQueueFilter,
  waitingMinutes,
  type Check,
} from "../review-rules";

const rule = {
  declared: "2014-03-02",
  referenceDate: "2026-12-12",
  calculation: "completed_years" as const,
  category: { ageMin: 10, ageMax: 12 },
};

describe("checklist", () => {
  it("asks the three checks for an identity paper and only legibility for a photo", () => {
    expect(checklistDone("identity", new Set<Check>(["name", "birth"]))).toBe(false);
    expect(checklistDone("identity", new Set<Check>(["name", "birth", "readable"]))).toBe(true);
    expect(checklistDone("photo", new Set<Check>(["readable"]))).toBe(true);
    expect(checklistDone("medical_certificate", new Set<Check>(["readable"]))).toBe(false);
  });
});

describe("date read on the paper", () => {
  it("says nothing while the field is empty", () => {
    expect(compareReadDate({ ...rule, read: "  " })).toEqual({ kind: "empty" });
  });
  it("accepts the same date as the file", () => {
    expect(compareReadDate({ ...rule, read: "2014-03-02" })).toEqual({ kind: "match" });
  });
  it("reports a different date with the age it would give, and whether the category still fits", () => {
    expect(compareReadDate({ ...rule, read: "2014-03-05" })).toEqual({
      kind: "mismatch",
      ageAtReference: 12,
      outOfCategory: false,
    });
    expect(compareReadDate({ ...rule, read: "2012-03-05" })).toEqual({
      kind: "mismatch",
      ageAtReference: 14,
      outOfCategory: true,
    });
  });
  it("uses the event's way of counting (birth year)", () => {
    expect(compareReadDate({ ...rule, calculation: "birth_year", read: "2016-12-30" })).toEqual({
      kind: "mismatch",
      ageAtReference: 10,
      outOfCategory: false,
    });
    expect(compareReadDate({ ...rule, calculation: "birth_year", read: "2017-01-01" })).toEqual({
      kind: "mismatch",
      ageAtReference: 9,
      outOfCategory: true,
    });
  });
  it("refuses a date that is not a date or comes after the reference day", () => {
    expect(compareReadDate({ ...rule, read: "02/03/2014" })).toEqual({ kind: "invalid" });
    expect(compareReadDate({ ...rule, read: "2027-01-01" })).toEqual({ kind: "invalid" });
  });
  it("has no upper bound for an open category", () => {
    expect(compareReadDate({ ...rule, category: { ageMin: 10, ageMax: null }, read: "1980-01-01" })).toMatchObject({
      outOfCategory: false,
    });
  });
});

describe("queue helpers", () => {
  it("counts whole minutes and never goes negative", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(waitingMinutes("2026-12-10T08:30:30Z", now)).toBe(89);
    expect(waitingMinutes("2026-12-10T10:05:00Z", now)).toBe(0);
    expect(waitingMinutes(null, now)).toBe(0);
  });
  it("falls back to everything on an unknown filter", () => {
    expect(parseQueueFilter("mineurs")).toBe("minors");
    expect(parseQueueFilter(["refuses", "x"])).toBe("refused");
    expect(parseQueueFilter("minors")).toBe("all"); // the address speaks French
    expect(parseQueueFilter("drop table")).toBe("all");
    expect(parseQueueFilter(undefined)).toBe("all");
  });
  it("keeps the minors, or the files already refused once", () => {
    const rows = [
      { id: "a", isMinor: true, refusals: 0 },
      { id: "b", isMinor: false, refusals: 1 },
      { id: "c", isMinor: true, refusals: 2 },
    ];
    expect(applyQueueFilter(rows, "all")).toHaveLength(3);
    expect(applyQueueFilter(rows, "minors").map((r) => r.id)).toEqual(["a", "c"]);
    expect(applyQueueFilter(rows, "refused").map((r) => r.id)).toEqual(["b", "c"]);
  });
});
