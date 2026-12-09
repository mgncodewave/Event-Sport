import { describe, expect, it } from "vitest";
import { ELASTIC_MAX, edgeForWheel, nextPull, rubberBand } from "../elastic";

describe("rubberBand", () => {
  it("is zero without pull and never reaches the maximum", () => {
    expect(rubberBand(0)).toBe(0);
    expect(rubberBand(-40)).toBe(0);
    expect(rubberBand(100_000)).toBeLessThan(ELASTIC_MAX);
  });

  it("grows with the pull but with less and less effect", () => {
    const first = rubberBand(100);
    const second = rubberBand(200) - rubberBand(100);
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(first);
  });
});

describe("edgeForWheel", () => {
  it("pulls the top by scrolling up and the bottom by scrolling down", () => {
    expect(edgeForWheel(-100, true, false)).toBe("top");
    expect(edgeForWheel(100, false, true)).toBe("bottom");
  });

  it("does nothing away from the edges or when scrolling toward the page", () => {
    expect(edgeForWheel(-100, false, false)).toBeNull();
    expect(edgeForWheel(100, true, false)).toBeNull();
    expect(edgeForWheel(-100, false, true)).toBeNull();
  });
});

describe("nextPull", () => {
  it("adds to the pull when scrolling further out and removes it when scrolling back", () => {
    expect(nextPull(50, "top", -30)).toBe(80);
    expect(nextPull(50, "top", 30)).toBe(20);
    expect(nextPull(50, "bottom", 30)).toBe(80);
    expect(nextPull(50, "bottom", -30)).toBe(20);
  });

  it("stops at rest, never negative", () => {
    expect(nextPull(10, "top", 100)).toBe(0);
    expect(nextPull(10, "bottom", -100)).toBe(0);
  });
});
