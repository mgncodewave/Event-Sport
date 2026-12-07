import { describe, expect, it } from "vitest";
import { POLL_FIRST_MS, POLL_HIDDEN_MS, POLL_MAX_MS, nextPollDelay } from "../polling";

describe("pace of the waiting screen", () => {
  it("starts quickly, then slows down without ever going past the ceiling", () => {
    const delays = Array.from({ length: 12 }, (_, attempt) => nextPollDelay(attempt, false));
    expect(delays[0]).toBe(POLL_FIRST_MS);
    for (let i = 1; i < delays.length; i++) expect(delays[i]!).toBeGreaterThanOrEqual(delays[i - 1]!);
    expect(Math.max(...delays)).toBe(POLL_MAX_MS);
    expect(delays.at(-1)).toBe(POLL_MAX_MS);
  });

  it("waits longer while the tab is hidden", () => {
    expect(nextPollDelay(0, true)).toBe(POLL_HIDDEN_MS);
    expect(nextPollDelay(10, true)).toBe(POLL_HIDDEN_MS);
  });

  it("treats a negative or fractional attempt as the first", () => {
    expect(nextPollDelay(-3, false)).toBe(POLL_FIRST_MS);
    expect(nextPollDelay(0.9, false)).toBe(POLL_FIRST_MS);
  });
});
