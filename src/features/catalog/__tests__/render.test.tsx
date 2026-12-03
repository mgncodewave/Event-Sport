import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EventCard } from "../event-card";
import { EventView } from "../event-view";
import type { PublicCategory, PublicEvent, PublicEventDetail } from "../types";

const NOW = new Date("2026-12-10T10:00:00Z");
const day = (offset: number, hour = 8) => new Date(Date.UTC(2026, 11, 10 + offset, hour)).toISOString();

/** Payloads of T10: whatever an organizer types must show up as text, never as markup or as a link that runs code. */
const PAYLOADS = [
  `<img src=x onerror=alert(1)>`,
  `<script>alert("xss")</script>`,
  `<svg onload=alert(1)>`,
  `"><iframe src="javascript:alert(1)"></iframe>`,
];

function hostile(payload: string): { event: PublicEvent; detail: PublicEventDetail } {
  const category: PublicCategory = {
    id: "c1",
    label: payload,
    ageMin: 12,
    ageMax: 14,
    sex: "any",
    level: payload,
    quota: 40,
    taken: 0,
    remaining: 40,
    priceFcfa: 5000,
    registrationDeadline: null,
  };
  return {
    event: {
      id: "e1",
      slug: "tournoi-piege",
      name: payload,
      sport: payload,
      description: `${payload}\n\n${payload}`,
      venue: payload,
      venueMapUrl: "javascript:alert(1)",
      coverImagePath: null,
      registrationOpensAt: day(-5),
      registrationClosesAt: day(10),
      registrationOverrideUntil: null,
      ageReferenceMode: "first_match",
      refund: { cutoffDays: 7, beforeCutoff: "full", afterCutoff: "none", medicalException: true },
      sessions: [{ id: "s1", name: payload, startsAt: day(14), endsAt: day(14, 16) }],
      categories: [category],
    },
    detail: { documents: [], rules: { version: 1, body: payload } },
  };
}

/** No element or attribute from the payload may exist: the dangerous characters must come out escaped as text. */
function expectInert(html: string) {
  expect(html).not.toMatch(/<(img|script|iframe)\b/i);
  // An event handler attribute inside a real tag (the same words are fine inside escaped text).
  expect(html).not.toMatch(/<[a-z][^>]*\son[a-z]+=/i);
  expect(html).not.toMatch(/(href|src|action)=["']\s*javascript:/i);
  expect(html).toContain("&lt;");
}

describe.each(PAYLOADS)("T10 hostile text is shown as text: %s", (payload) => {
  const { event, detail } = hostile(payload);

  it("in the event card of the list and the home page", () => {
    expectInert(renderToStaticMarkup(<ul>{<EventCard event={event} now={NOW} />}</ul>));
  });

  it("in the event page (name, description, venue, categories, sessions, rules, map link)", () => {
    expectInert(
      renderToStaticMarkup(<EventView event={event} detail={detail} now={NOW} baseUrl="https://event.example" />),
    );
  });
});
