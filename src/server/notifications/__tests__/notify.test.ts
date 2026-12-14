import { describe, expect, it } from "vitest";
import { catalogKinds, notificationCatalog, criticalCategories } from "@/messages/notification-catalog";
import { notify, type NotifyDb } from "../notify";

function fakeDb(over: Partial<NotifyDb> = {}) {
  const calls: Parameters<NotifyDb["notifyProfile"]>[0][] = [];
  const db: NotifyDb = {
    async notifyProfile(a) {
      calls.push(a);
      return 1;
    },
    ...over,
  };
  return { db, calls };
}

describe("notify()", () => {
  it("writes the catalogue text with the category and the destination", async () => {
    const { db, calls } = fakeDb();
    const result = await notify(db, {
      profileId: "p1",
      kind: "inapp.payment.confirmed",
      dedupeKey: "pay:1",
      vars: { event: "Open de basket", amount: 10000 },
    });
    expect(result).toEqual({ ok: true, id: 1 });
    expect(calls[0]).toMatchObject({ category: "payment", href: "/inscriptions", dedupeKey: "pay:1", eventId: null });
    expect(calls[0]?.body).toContain("Open de basket");
    expect(calls[0]?.body).toContain("10 000 FCFA");
  });

  it("keeps a destination of this site and refuses an outside one", async () => {
    const { db, calls } = fakeDb();
    await notify(db, { profileId: "p", kind: "inapp.event.changed", dedupeKey: "a", href: "/inscriptions/42" });
    await notify(db, { profileId: "p", kind: "inapp.event.changed", dedupeKey: "b", href: "//evil.example/x" });
    await notify(db, { profileId: "p", kind: "inapp.event.changed", dedupeKey: "c", href: "https://evil.example" });
    expect(calls.map((c) => c.href)).toEqual(["/inscriptions/42", "/inscriptions", "/inscriptions"]);
  });

  it("never breaks the business action: a failure comes back as ok=false", async () => {
    const { db } = fakeDb({
      async notifyProfile() {
        throw new Error("down");
      },
    });
    expect(await notify(db, { profileId: "p", kind: "inapp.seat.reserved", dedupeKey: "x" })).toEqual({
      ok: false,
      id: null,
    });
  });
});

describe("catalogue", () => {
  it("has short texts without emoji for every kind", () => {
    for (const kind of catalogKinds) {
      const { title, body } = notificationCatalog[kind].render({
        event: "Open",
        person: "Jean",
        amount: 5000,
        count: 2,
      });
      expect(title.length).toBeGreaterThan(0);
      expect(title.length).toBeLessThanOrEqual(120);
      expect(body.length).toBeLessThanOrEqual(300);
      expect(`${title}${body}`).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(kind).toMatch(/^inapp\.[a-z_.]+$/);
    }
  });

  it("puts security and money in critical categories", () => {
    expect(criticalCategories).toEqual(expect.arrayContaining(["account", "payment"]));
    expect(notificationCatalog["inapp.payment.confirmed"].category).toBe("payment");
    expect(notificationCatalog["inapp.account.email_changed"].category).toBe("account");
  });
});
