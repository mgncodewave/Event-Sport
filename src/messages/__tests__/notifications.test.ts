import { describe, expect, it } from "vitest";
import {
  isGsm7,
  notificationKinds,
  renderNotification,
  toGsm7,
  type Audience,
  type NotificationVars,
} from "@/messages/notifications";

/** Reasonable values: what real events look like (name and place of ordinary length, a first name). */
const base: NotificationVars = {
  event: "Weekend Cup 2026",
  venue: "Stade de Libreville",
  startsAt: new Date("2027-03-13T09:00:00Z"),
  person: "Jean",
  amount: 5000,
  until: new Date("2027-03-10T14:30:00Z"),
  cash: false,
  reason: "unreadable",
  docType: "parental_authorization",
  missing: "documents",
};
const now = new Date("2027-03-12T08:00:00Z");
const baseUrl = "https://events-sporting.ga";
/** Long values (names the provider cuts at 28 characters in the SMS): two segments at most, still plain GSM-7. */
const worst: Partial<NotificationVars> = {
  event: "Weekend Cup 2026 Tournoi des jeunes de Libreville",
  venue: "Stade omnisports de Libreville Nord",
  person: "Jean-Baptiste-Emmanuel",
};
const audiences: Audience[] = ["self", "guardian"];

/** Variables shaped for what a kind needs (the database fills the others with defaults). */
function render(kind: (typeof notificationKinds)[number], audience: Audience, vars: Partial<NotificationVars> = {}) {
  return renderNotification({ kind, audience, vars: { ...base, ...vars }, baseUrl, now });
}

describe("notification texts (readability test, P10)", () => {
  for (const kind of notificationKinds) {
    for (const audience of audiences) {
      describe(`${kind} / ${audience}`, () => {
        const message = render(kind, audience);

        it("fits one SMS segment with plain GSM-7 characters", () => {
          expect(isGsm7(message.sms)).toBe(true);
          expect(message.sms.length).toBeLessThanOrEqual(160);
        });

        it("stays within two segments with long names and places", () => {
          const long = render(kind, audience, worst);
          expect(isGsm7(long.sms)).toBe(true);
          expect(long.sms.length).toBeLessThanOrEqual(306);
        });

        it("has no emoji, no unresolved variable and ends with the single sender name", () => {
          for (const text of [message.sms, message.email.subject, message.email.text]) {
            expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
            expect(text).not.toMatch(/[{}]|undefined|null|NaN|\[object/);
          }
          expect(message.sms.endsWith("Events Sporting.")).toBe(true);
          expect(message.email.text).toContain("Events Sporting.");
        });

        it("uses the right voice: tu for a participant, vous for a parent", () => {
          const informal = /\b(tu|ton|ta|tes|toi)\b|\b(reprends|paie|règle|viens|dépose)\b/i;
          const formal = /\b(vous|votre|vos)\b|\b(reprenez|merci de)\b/i;
          if (audience === "self") expect(message.sms.replace(/rendez-vous/gi, "")).not.toMatch(formal);
          else expect(message.sms).not.toMatch(informal);
        });

        it("keeps the e-mail whole: subject, official contact, how to recognise our messages", () => {
          expect(message.email.subject).toContain(base.event);
          expect(message.email.text).toContain("+241 62 97 86 04");
          expect(message.email.text).toContain(`${baseUrl}/messages-officiels`);
          expect(message.email.html).toContain("<a href=");
          expect(message.email.html).not.toContain("<script");
        });
      });
    }
  }

  it("covers every kind the database can queue", () => {
    expect(notificationKinds).toHaveLength(12);
  });

  it("names the child to a parent and nobody to the participant", () => {
    expect(render("registration.received", "guardian").sms).toContain("Jean");
    expect(render("registration.received", "self").sms).not.toContain("Jean");
  });

  it("takes event, place, date, amount and link from the variables only", () => {
    const text = render("payment.confirmed", "self", { event: "Open Exemple", amount: 7500 }).sms;
    expect(text).toContain("Open Exemple");
    expect(text).toContain("7 500 FCFA");
    expect(text).toContain(`${baseUrl}/inscriptions`);
    const placeText = render("registration.validated", "self", { venue: "Salle Exemple" }).sms;
    expect(placeText).toContain("Salle Exemple");
    expect(placeText).toContain("13 mars");
    expect(render("registration.validated", "self", { venue: "Salle Exemple" }).email.text).toContain("samedi 13 mars");
    expect(placeText).toContain("10:00");
  });

  it("says why a document was refused", () => {
    expect(render("documents.refused", "self", { reason: "name_mismatch" }).sms).toContain("le nom ne correspond pas");
    expect(render("documents.refused", "guardian", { reason: "other" }).sms).toContain("voir le dossier");
  });

  it("tells a cash reservation from an online one and gives no payment link for cash", () => {
    const cash = render("seat.reserved", "self", { cash: true }).sms;
    const online = render("seat.reserved", "self", { cash: false }).sms;
    expect(cash).toContain("guichet");
    expect(cash).not.toContain("/inscriptions");
    expect(online).toContain("/inscriptions");
  });

  it("says tomorrow the day before and today on the day, and tells what is missing in a reminder", () => {
    expect(render("reminder.j1", "self").sms).toContain("c'est demain");
    expect(
      renderNotification({
        kind: "reminder.j1",
        audience: "self",
        vars: base,
        baseUrl,
        now: new Date("2027-03-13T05:00:00Z"),
      }).sms,
    ).toContain("aujourd'hui");
    expect(render("reminder.j3", "self", { missing: "payment" }).sms).toContain("payer");
    expect(render("reminder.j7", "guardian", { missing: "documents" }).sms).toContain("documents de Jean");
  });

  it("still reads when the variables are empty (nothing breaks, no word 'undefined')", () => {
    const empty: Partial<NotificationVars> = {
      event: "",
      venue: "",
      startsAt: null,
      until: null,
      person: "",
      reason: null,
      docType: null,
      missing: null,
    };
    for (const kind of notificationKinds) {
      const text = render(kind, "guardian", empty).sms;
      expect(text).not.toMatch(/undefined|null|NaN/);
      expect(isGsm7(text)).toBe(true);
    }
  });

  it("cuts a very long event name and place so the SMS stays short", () => {
    const long = "A".repeat(200);
    const message = render("registration.validated", "self", { event: long, venue: long });
    expect(message.sms.length).toBeLessThanOrEqual(200);
    expect(message.email.subject).toContain(long);
    expect(message.email.text).toContain(long);
  });

  it("escapes the HTML of the e-mail", () => {
    const html = render("payment.failed", "self", { event: '<img src=x onerror="alert(1)">' }).email.html;
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("turns typographic characters into GSM-7 without losing words", () => {
    expect(toGsm7("Tournoi d’été à Mbolo – août : ça ôte l’œil")).toBe("Tournoi d'été à Mbolo - aout : ca ote l'oeil");
    expect(isGsm7(toGsm7("été ê â î ô û ï «x» … 😀"))).toBe(true);
  });
});
