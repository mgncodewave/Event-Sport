import { describe, expect, it } from "vitest";
import { emailKinds, renderNotification, type NotificationVars } from "@/messages/notifications";

const vars: NotificationVars = {
  event: "Weekend Cup 2026",
  venue: "Stade de Libreville",
  startsAt: new Date("2027-03-13T09:00:00Z"),
  person: "Jean",
  amount: 5000,
  until: null,
  cash: false,
  reason: "Pièce illisible",
  docType: "identity",
  missing: null,
  count: 12,
  category: "Seniors",
  percent: 80,
};
const base = "https://events-sporting.ga";
const render = (kind: (typeof emailKinds)[number], extra: Partial<NotificationVars> = {}, ids = {}) =>
  renderNotification({ kind, audience: "self", vars: { ...vars, ...extra }, baseUrl: base, now: new Date(), ...ids });

describe("e-mail texts of lot E1 (one test per kind of the catalog)", () => {
  for (const kind of emailKinds) {
    it(`${kind}: complete, escaped, light, signed`, () => {
      const message = render(kind);
      expect(message.title.length).toBeGreaterThan(3);
      for (const text of [message.email.subject, message.email.text]) {
        expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(text).not.toMatch(/[{}]|undefined|null|NaN|\[object/);
      }
      expect(message.email.text).toContain("Events Sporting.");
      expect(message.email.text).toContain(`${base}/messages-officiels`);
      expect(Buffer.byteLength(message.email.html)).toBeLessThan(30_000);
      expect(message.email.html).toMatch(/^<!doctype html>/);
    });
  }

  it("keeps the HTML of a hostile event name, category or reason inert", () => {
    const evil = '<img src=x onerror="alert(1)">';
    for (const kind of emailKinds) {
      const html = render(kind, { event: evil, category: evil, reason: evil }).email.html;
      expect(html).not.toContain("<img");
      expect(html).not.toContain("<script");
    }
  });

  it("links to the screen concerned", () => {
    const ids = { registrationId: "r-1", eventId: "e-1" };
    expect(render("payment.declared", {}, ids).email.text).toContain(`${base}/inscriptions/r-1`);
    expect(render("organizer.registration_new", {}, ids).email.text).toContain(`${base}/staff/evenements/e-1`);
    expect(render("organizer.documents_pending", {}, ids).email.text).toContain(
      `${base}/staff/evenements/e-1/documents`,
    );
    expect(render("admin.organizer_pending").email.text).toContain(`${base}/staff/administration`);
  });

  it("says how many facts a grouped organizer e-mail covers", () => {
    expect(render("organizer.registration_new").email.text).toContain("12 nouvelles inscriptions");
    expect(render("organizer.registration_new", { count: 1 }).email.text).toContain("une nouvelle inscription");
  });

  it("tells a declared payment from a confirmed one", () => {
    expect(render("payment.declared").email.text).toMatch(/pas encore une confirmation/);
  });

  it("names the threshold reached and gives the reason of a refusal", () => {
    expect(render("organizer.capacity", { percent: 100 }).title).toBe("Catégorie complète");
    expect(render("registration.rejected").email.text).toContain("Motif : Pièce illisible.");
  });

  it("security messages carry no event and no link to a file", () => {
    const message = render("security.login", { event: "" });
    expect(message.email.subject).toBe("Nouvelle connexion");
    expect(message.email.html).not.toContain("Voir le détail");
  });
});
