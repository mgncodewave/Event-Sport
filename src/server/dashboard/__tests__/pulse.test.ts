import { describe, expect, it } from "vitest";
import { collectedFcfa, eventPulse } from "../pulse";

const now = new Date("2026-12-08T12:00:00Z");

describe("dashboard pulse", () => {
  it("counts live files only and builds a cumulative curve ending on today's total", () => {
    const pulse = eventPulse(
      [
        { status: "paid", created_at: "2026-12-01T09:00:00Z" },
        { status: "documents_review", created_at: "2026-12-07T09:00:00Z" },
        { status: "reserved_cash", created_at: "2026-12-08T09:00:00Z" },
        { status: "expired", created_at: "2026-12-05T09:00:00Z" },
        { status: "draft", created_at: "2026-12-08T10:00:00Z" },
        { status: "cancelled", created_at: "2026-12-02T09:00:00Z" },
      ],
      now,
      7,
    );
    expect(pulse.registered).toBe(3);
    expect(pulse.documentsReview).toBe(1);
    expect(pulse.reservedCash).toBe(1);
    expect(pulse.series.map((p) => p.total)).toEqual([1, 1, 1, 1, 1, 2, 3]);
    expect(pulse.series.at(-1)?.day).toBe("2026-12-08");
  });

  it("uses the Libreville day, not UTC (23:30 UTC on the 7th is the 8th in Libreville)", () => {
    const pulse = eventPulse([{ status: "paid", created_at: "2026-12-07T23:30:00Z" }], now, 2);
    expect(pulse.series).toEqual([
      { day: "2026-12-07", total: 0 },
      { day: "2026-12-08", total: 1 },
    ]);
  });

  it("adds the confirmed money only, in whole FCFA", () => {
    expect(
      collectedFcfa([
        { status: "confirmed", amount_fcfa: 5000, received_amount_fcfa: 5000 },
        { status: "confirmed", amount_fcfa: 5000, received_amount_fcfa: null },
        { status: "pending", amount_fcfa: 5000, received_amount_fcfa: null },
      ]),
    ).toBe(10000);
  });
});
