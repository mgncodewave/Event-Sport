import { describe, expect, it } from "vitest";
import { MemoryRateLimiter } from "@/lib/rate-limit";
import { MockEmailProvider } from "@/server/email/provider";
import { MockSmsProvider } from "@/server/sms/provider";
import { runNotifications, type ClaimedRow, type MarkResult, type OutboxDb, type WorkerDeps } from "../worker";

const vars = {
  event: "Weekend Cup 2026",
  venue: "Stade de Libreville",
  tz: "Africa/Libreville",
  starts_at: "2027-03-13T09:00:00+00:00",
  person: "Jean",
  for_other: false,
  amount: 5000,
};

function row(over: Partial<ClaimedRow> = {}): ClaimedRow {
  return {
    id: crypto.randomUUID(),
    kind: "payment.confirmed",
    channel: "sms",
    audience: "self",
    registration_id: null,
    event_id: null,
    vars,
    attempts: 0,
    phone: "+24166000001",
    email: "participant@exemple.test",
    ...over,
  };
}

class FakeDb implements OutboxDb {
  marks: { id: string; result: MarkResult; error?: string }[] = [];
  remindersAt: Date[] = [];
  housekeeping_calls = 0;
  constructor(private rows: ClaimedRow[]) {}
  async queueReminders(at: Date) {
    this.remindersAt.push(at);
    return 2;
  }
  async claim() {
    const out = this.rows;
    this.rows = [];
    return out;
  }
  async mark(id: string, result: MarkResult, error?: string) {
    this.marks.push({ id, result, error });
    return result === "retry" ? "retry" : result;
  }
  async housekeeping() {
    this.housekeeping_calls += 1;
    return 0;
  }
}

function setup(rows: ClaimedRow[], over: Partial<WorkerDeps> = {}) {
  const db = new FakeDb(rows);
  const sms = new MockSmsProvider([]);
  const email = new MockEmailProvider([]);
  const alerts: string[] = [];
  const deps: WorkerDeps = {
    db,
    sms,
    email,
    limiter: new MemoryRateLimiter(),
    dailySmsBudget: 100,
    allowedCountryCodes: ["241"],
    baseUrl: "https://events-sporting.ga",
    now: () => new Date("2027-03-12T08:00:00Z"),
    alert: async (event) => {
      alerts.push(event);
    },
    ...over,
  };
  return { db, sms, email, alerts, deps };
}

describe("notification worker", () => {
  it("sends an SMS and an e-mail through the providers and closes each row once", async () => {
    const { db, sms, email, deps } = setup([
      row(),
      row({ channel: "email", kind: "seat.reserved", vars: { ...vars, until: "2027-03-10T14:30:00Z" } }),
    ]);
    const summary = await runNotifications(deps);
    expect(summary).toMatchObject({ claimed: 2, sent: 2, retried: 0, failed: 0, skipped: 0, reminders: 2 });
    expect(sms.messagesFor("+24166000001")).toHaveLength(1);
    expect(sms.messagesFor("+24166000001")[0]!.body).toContain("5 000 FCFA");
    expect(email.messagesFor("participant@exemple.test")).toHaveLength(1);
    expect(email.messagesFor("participant@exemple.test")[0]!.subject).toContain("Weekend Cup 2026");
    expect(db.marks.map((m) => m.result)).toEqual(["sent", "sent"]);
    expect(db.housekeeping_calls).toBe(1);
  });

  it("asks the database for the due reminders with the current time", async () => {
    const { db, deps } = setup([]);
    await runNotifications(deps);
    expect(db.remindersAt).toEqual([new Date("2027-03-12T08:00:00Z")]);
  });

  it("keeps the order the database chose (oldest first)", async () => {
    const first = row({ kind: "seat.reserved", vars: { ...vars, until: "2027-03-10T14:30:00Z" } });
    const second = row({ kind: "payment.confirmed" });
    const third = row({ kind: "registration.validated" });
    const { sms, deps } = setup([first, second, third]);
    await runNotifications(deps);
    const bodies = sms
      .messagesFor("+24166000001")
      .map((m) => m.body)
      .reverse();
    expect(bodies[0]).toMatch(/^Place réservée|^Place reservee/);
    expect(bodies[1]).toMatch(/^Paiement confirmé|^Paiement confirme/);
    expect(bodies[2]).toMatch(/^Dossier validé|^Dossier valide/);
  });

  it("marks a failed send for retry and never writes the number or the text in the error", async () => {
    const failing = {
      name: "down",
      send: async () => Promise.reject(new Error("gateway refused +24166000001: Weekend Cup")),
    };
    const { db, deps } = setup([row()], { sms: failing });
    const summary = await runNotifications(deps);
    expect(summary).toMatchObject({ sent: 0, retried: 1 });
    expect(db.marks).toEqual([{ id: expect.any(String), result: "retry", error: "send_failed" }]);
  });

  it("does not send twice: a row is closed after one successful send and no row is sent without being claimed", async () => {
    const one = row();
    const { sms, deps } = setup([one]);
    await runNotifications(deps);
    await runNotifications(deps); // the fake database hands nothing more: nothing is sent again
    expect(sms.messagesFor("+24166000001")).toHaveLength(1);
  });

  it("skips what cannot be sent and says why", async () => {
    const { db, sms, deps } = setup([
      row({ phone: null }),
      row({ phone: "+33612345678" }),
      row({ channel: "email", email: null }),
      row({ kind: "login.code" }),
      row({ vars: { amount: "not a number" } }),
    ]);
    const summary = await runNotifications(deps);
    expect(summary).toMatchObject({ skipped: 5, sent: 0 });
    expect(db.marks.map((m) => m.error)).toEqual([
      "no_phone",
      "country_not_allowed",
      "no_email",
      "unknown_kind",
      "bad_variables",
    ]);
    expect(sms.messagesFor("+33612345678")).toHaveLength(0);
  });

  it("respects the daily SMS budget: alerts at half and when it runs out, defers the rest (no loss)", async () => {
    const rows = [row(), row(), row(), row()];
    const { db, sms, alerts, deps } = setup(rows, { dailySmsBudget: 2 });
    const summary = await runNotifications(deps);
    expect(summary).toMatchObject({ sent: 2, deferred: 2 });
    expect(sms.messagesFor("+24166000001")).toHaveLength(2);
    expect(alerts).toEqual(["sms_budget_half", "sms_budget_exhausted"]);
    expect(db.marks.filter((m) => m.result === "deferred").every((m) => m.error === "sms_budget")).toBe(true);
  });

  it("does not spend the SMS budget on e-mails", async () => {
    const { sms, email, deps } = setup([row({ channel: "email" }), row({ channel: "email" }), row()], {
      dailySmsBudget: 1,
    });
    const summary = await runNotifications(deps);
    expect(summary.sent).toBe(3);
    expect(email.messagesFor("participant@exemple.test")).toHaveLength(2);
    expect(sms.messagesFor("+24166000001")).toHaveLength(1);
  });

  it("writes to a parent in the formal voice and to the participant in the informal one", async () => {
    const { sms, deps } = setup([
      row({ audience: "guardian", kind: "registration.received" }),
      row({ audience: "self", kind: "registration.received", phone: "+24166000002" }),
    ]);
    await runNotifications(deps);
    expect(sms.messagesFor("+24166000001")[0]!.body).toContain("les pièces de Jean");
    expect(sms.messagesFor("+24166000002")[0]!.body).toContain("tes pièces");
  });
});

describe("messages written by notify()", () => {
  it("sends the catalogue text by e-mail and closes the row", async () => {
    const generic = row({
      kind: "inapp.payment.confirmed",
      channel: "email",
      vars: { generic: { title: "Paiement confirmé", lines: ["Nous avons reçu 10 000 FCFA."], href: "/inscriptions" } },
    });
    const { deps, db, email } = setup([generic]);
    const summary = await runNotifications(deps);
    expect(summary.sent).toBe(1);
    expect(db.marks[0]?.result).toBe("sent");
    const sent = email.messagesFor("participant@exemple.test")[0];
    expect(sent?.subject).toBe("Paiement confirmé");
    expect(sent?.text).toContain("https://events-sporting.ga/inscriptions");
    expect(sent?.html).not.toContain("<script");
  });

  it("skips a generic row that is not an e-mail", async () => {
    const generic = row({
      kind: "inapp.payment.confirmed",
      channel: "sms",
      vars: { generic: { title: "t", lines: ["l"] } },
    });
    const { deps, db } = setup([generic]);
    await runNotifications(deps);
    expect(db.marks[0]).toMatchObject({ result: "skipped", error: "unsupported_channel" });
  });
});
