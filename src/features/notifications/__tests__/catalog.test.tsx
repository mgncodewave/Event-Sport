import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { describeNotification, groupByDay, notificationHref, type NotificationRow } from "../catalog";
import { NotificationList } from "../notification-list";

const now = new Date("2027-03-12T10:00:00Z");
const row = (over: Partial<NotificationRow> = {}): NotificationRow => ({
  id: 1,
  kind: "payment.declared",
  payload: { event: "Weekend Cup", registration_id: "11111111-1111-4111-8111-111111111111" },
  created_at: "2027-03-12T09:00:00Z",
  read_at: null,
  ...over,
});

describe("notification catalog (in-app)", () => {
  it("gives a title, the event and the screen of the file", () => {
    const view = describeNotification(row(), now);
    expect(view).toMatchObject({ title: "Paiement déclaré", body: "Weekend Cup", unread: true, day: "Aujourd’hui" });
    expect(view.href).toBe("/inscriptions/11111111-1111-4111-8111-111111111111");
  });

  it("sends organizer messages to the event in the back-office", () => {
    const event = "22222222-2222-4222-8222-222222222222";
    expect(notificationHref("organizer.documents_pending", { event_id: event })).toBe(
      `/staff/evenements/${event}/documents`,
    );
    expect(notificationHref("organizer.capacity", { event_id: event })).toBe(`/staff/evenements/${event}`);
    expect(notificationHref("security.login", {})).toBe("/profil");
  });

  it("never builds a link from something that is not an identifier", () => {
    expect(notificationHref("payment.declared", { registration_id: "../../admin" })).toBe("/notifications");
    expect(notificationHref("organizer.capacity", { event_id: "javascript:alert(1)" })).toBe("/notifications");
  });

  it("an unknown kind still reads", () => {
    expect(describeNotification(row({ kind: "x.y", payload: null }), now).title).toBe("Notification");
  });

  it("groups by Libreville day, newest first", () => {
    const groups = groupByDay(
      [
        row({ id: 2 }),
        row({ id: 1, created_at: "2027-03-11T09:00:00Z" }),
        row({ id: 0, created_at: "2027-03-01T09:00:00Z" }),
      ],
      now,
    );
    expect(groups.map((g) => g.day)).toEqual(["Aujourd’hui", "Hier", "lundi 1 mars"]);
  });

  it("keeps a hostile event name or reason as text (no XSS through title or body)", () => {
    const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    const html = renderToStaticMarkup(
      <NotificationList groups={groupByDay([row({ payload: { event: evil, reason: evil } })], now)} />,
    );
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;img");
  });
});
