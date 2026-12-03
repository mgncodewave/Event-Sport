import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  TRANSITIONS,
  canTransition,
  effectiveStatus,
  formatCountdown,
  holdsSeat,
  isActive,
  isEditable,
  referenceOf,
  secondsLeft,
  type RegistrationStatus,
} from "../status";

const ALL = Object.keys(TRANSITIONS) as RegistrationStatus[];
const NOW = new Date("2026-12-05T10:00:00Z");
const past = "2026-12-05T09:59:00Z";
const future = "2026-12-05T10:15:00Z";

describe("state machine (doc 01 §6)", () => {
  it("lists all twelve statuses", () => {
    expect(ALL).toHaveLength(12);
  });

  it("matches the list enforced by the database, move for move", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261205120000_registrations.sql"), "utf8");
    const body = sql.slice(
      sql.indexOf("registration_transition_allowed"),
      sql.indexOf("A seat is taken by a paid file"),
    );
    const pairs = [...body.matchAll(/\('([a-z_]+)', '([a-z_]+)'\)/g)].map((m) => `${m[1]}>${m[2]}`).sort();
    const ours = ALL.flatMap((from) => TRANSITIONS[from].map((to) => `${from}>${to}`)).sort();
    expect(pairs).toEqual(ours);
  });

  it("allows only the listed moves, for every pair of statuses", () => {
    for (const from of ALL) {
      for (const to of ALL) {
        expect(canTransition(from, to), `${from} -> ${to}`).toBe(TRANSITIONS[from].includes(to));
      }
    }
  });

  it("never leaves a final status", () => {
    for (const final of ["present", "abandoned", "refunded"] as const) expect(TRANSITIONS[final]).toEqual([]);
  });

  it("never moves into draft", () => {
    for (const from of ALL) expect(canTransition(from, "draft")).toBe(false);
  });

  it("resumes an expired file through a new hold only", () => {
    expect(TRANSITIONS.expired).toEqual(["pending_payment", "reserved_cash"]);
  });
});

describe("a hold that has run out reads as expired (RG-04)", () => {
  it("expires only the two waiting statuses, only after the deadline", () => {
    expect(effectiveStatus("pending_payment", past, NOW)).toBe("expired");
    expect(effectiveStatus("reserved_cash", past, NOW)).toBe("expired");
    expect(effectiveStatus("pending_payment", future, NOW)).toBe("pending_payment");
    expect(effectiveStatus("pending_payment", NOW.toISOString(), NOW)).toBe("expired"); // at the very second
    for (const status of ["draft", "paid", "validated", "expired", "abandoned"] as const) {
      expect(effectiveStatus(status, past, NOW)).toBe(status);
    }
  });

  it("counts seconds left, never below zero", () => {
    expect(secondsLeft(future, NOW)).toBe(900);
    expect(secondsLeft(past, NOW)).toBe(0);
    expect(secondsLeft(null, NOW)).toBe(0);
    expect(secondsLeft("2026-12-05T10:00:00.400Z", NOW)).toBe(1);
  });

  it("holds a seat for paid files and live holds only", () => {
    for (const status of ["paid", "documents_review", "rejected", "validated", "present"] as const) {
      expect(holdsSeat(status, null, NOW)).toBe(true);
    }
    expect(holdsSeat("pending_payment", future, NOW)).toBe(true);
    expect(holdsSeat("reserved_cash", future, NOW)).toBe(true);
    expect(holdsSeat("pending_payment", past, NOW)).toBe(false);
    for (const status of ["draft", "expired", "abandoned", "cancelled", "refunded"] as const) {
      expect(holdsSeat(status, future, NOW)).toBe(false);
    }
  });
});

describe("what the participant can do", () => {
  it("edits a draft or an expired file only", () => {
    expect(ALL.filter(isEditable).sort()).toEqual(["draft", "expired"]);
  });

  it("calls a file active unless it ended", () => {
    expect(ALL.filter((s) => !isActive(s)).sort()).toEqual(["abandoned", "cancelled", "refunded"]);
  });

  it("derives a short desk reference from the id", () => {
    expect(referenceOf("3f2a9c1e-0000-4000-8000-000000000000")).toBe("INS-3F2A9C1E");
  });

  it("formats the countdown", () => {
    expect(formatCountdown(900)).toBe("15:00");
    expect(formatCountdown(59.7)).toBe("00:59");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-5)).toBe("00:00");
    expect(formatCountdown(3725)).toBe("1:02:05");
  });
});
