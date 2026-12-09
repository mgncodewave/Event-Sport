import { describe, expect, it } from "vitest";
import { availabilityOf, categoryAvailability, closingInstant, fromPrice, seatsLeft } from "../availability";
import { countdownLabel } from "../countdown";
import {
  PAGE_SIZE,
  activeFilterCount,
  emptyFilters,
  filterEvents,
  fold,
  listSports,
  paginate,
  parseFilters,
  sortEvents,
  toSearchString,
} from "../filters";
import {
  absoluteUrl,
  eventPath,
  isSlug,
  metaDescription,
  registrationPath,
  safeHttpsUrl,
  shareText,
  shortPath,
  whatsappShareUrl,
} from "../share";
import type { PublicCategory, PublicEvent } from "../types";

const NOW = new Date("2026-12-10T10:00:00Z");
const day = (offset: number, hour = 8) => new Date(Date.UTC(2026, 11, 10 + offset, hour)).toISOString();

function category(overrides: Partial<PublicCategory> = {}): PublicCategory {
  return {
    id: "c1",
    label: "U13 à U15",
    ageMin: 12,
    ageMax: 14,
    sex: "any",
    level: null,
    quota: 40,
    taken: 0,
    remaining: 40,
    priceFcfa: 5000,
    registrationDeadline: null,
    ...overrides,
  };
}

function event(overrides: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: "e1",
    slug: "tournoi-jeunes",
    name: "Tournoi des jeunes",
    sport: "Football",
    description: "",
    venue: "Stade de l’Amitié, Libreville",
    venueMapUrl: null,
    coverImagePath: null,
    registrationOpensAt: day(-5),
    registrationClosesAt: day(10),
    registrationOverrideUntil: null,
    ageReferenceMode: "first_match",
    refund: { cutoffDays: 7, beforeCutoff: "minus_operator_fees", afterCutoff: "none", medicalException: true },
    sessions: [{ id: "s1", name: "Samedi", startsAt: day(14), endsAt: day(14, 16) }],
    categories: [category()],
    ...overrides,
  };
}

describe("availabilityOf", () => {
  it("is open inside the window with a seat left", () => {
    expect(availabilityOf(event(), NOW)).toBe("open");
  });

  it("is soon before the opening date", () => {
    expect(availabilityOf(event({ registrationOpensAt: day(2) }), NOW)).toBe("soon");
  });

  it("is closed after the closing date", () => {
    expect(availabilityOf(event({ registrationClosesAt: day(-1) }), NOW)).toBe("closed");
  });

  it("closes at the first session when no closing date is set", () => {
    const e = event({
      registrationClosesAt: null,
      sessions: [{ id: "s", name: "Hier", startsAt: day(-1), endsAt: day(-1, 12) }],
    });
    expect(availabilityOf(e, NOW)).toBe("closed");
  });

  it("a waiver of the manager postpones the closing", () => {
    const e = event({ registrationClosesAt: day(-1), registrationOverrideUntil: day(3) });
    expect(availabilityOf(e, NOW)).toBe("open");
  });

  it("is full when every category has no seat left", () => {
    const e = event({
      categories: [category({ remaining: 0, taken: 40 }), category({ id: "c2", remaining: 0, quota: 0 })],
    });
    expect(availabilityOf(e, NOW)).toBe("full");
  });

  it("stays open while one category still has seats", () => {
    const e = event({ categories: [category({ remaining: 0 }), category({ id: "c2", remaining: 3 })] });
    expect(availabilityOf(e, NOW)).toBe("open");
  });

  it("is closed when every category passed its own deadline", () => {
    const e = event({ categories: [category({ registrationDeadline: day(-2) })] });
    expect(availabilityOf(e, NOW)).toBe("closed");
  });
});

describe("categories", () => {
  it("full beats open, a passed deadline beats full", () => {
    expect(categoryAvailability(category(), NOW)).toBe("open");
    expect(categoryAvailability(category({ remaining: 0 }), NOW)).toBe("full");
    expect(categoryAvailability(category({ remaining: 0, registrationDeadline: day(-1) }), NOW)).toBe("closed");
  });

  it("from-price ignores categories that cannot take anyone, seats count the open ones", () => {
    const e = event({
      categories: [
        category({ priceFcfa: 2000, remaining: 0 }),
        category({ id: "c2", priceFcfa: 7500, remaining: 5 }),
        category({ id: "c3", priceFcfa: 5000, remaining: 2 }),
      ],
    });
    expect(fromPrice(e, NOW)).toBe(5000);
    expect(seatsLeft(e, NOW)).toBe(7);
  });

  it("from-price falls back to all categories when none is open, and is null without category", () => {
    expect(fromPrice(event({ categories: [category({ priceFcfa: 3000, remaining: 0 })] }), NOW)).toBe(3000);
    expect(fromPrice(event({ categories: [] }), NOW)).toBeNull();
  });

  it("the closing instant is the latest of closing date and waiver", () => {
    expect(
      closingInstant(event({ registrationClosesAt: day(2), registrationOverrideUntil: day(5) }))?.toISOString(),
    ).toBe(day(5));
    expect(closingInstant(event({ registrationClosesAt: null, registrationOverrideUntil: null }))?.toISOString()).toBe(
      day(14),
    );
  });
});

describe("countdownLabel", () => {
  it("counts whole days from two days out", () => {
    expect(countdownLabel(new Date(NOW.getTime() + 3 * 86_400_000 + 3600_000), NOW)).toBe(
      "Plus que 3 jours pour t’inscrire",
    );
  });

  it("switches to hours and minutes in the last 48 hours, then minutes", () => {
    expect(countdownLabel(new Date(NOW.getTime() + 5 * 3600_000 + 20 * 60_000), NOW)).toBe(
      "Plus que 5 h 20 pour t’inscrire",
    );
    expect(countdownLabel(new Date(NOW.getTime() + 47 * 3600_000), NOW)).toBe("Plus que 47 h 00 pour t’inscrire");
    expect(countdownLabel(new Date(NOW.getTime() + 20 * 60_000), NOW)).toBe("Plus que 20 min pour t’inscrire");
    expect(countdownLabel(new Date(NOW.getTime() + 5_000), NOW)).toBe("Plus que 1 min pour t’inscrire");
  });

  it("leaves a deadline more than two weeks away to the closing date", () => {
    expect(countdownLabel(new Date(NOW.getTime() + 14 * 86_400_000 + 3600_000), NOW)).toBe(
      "Plus que 14 jours pour t’inscrire",
    );
    expect(countdownLabel(new Date(NOW.getTime() + 144 * 86_400_000), NOW)).toBeNull();
  });

  it("is null when there is no deadline or it has passed", () => {
    expect(countdownLabel(null, NOW)).toBeNull();
    expect(countdownLabel(new Date(NOW.getTime() - 1), NOW)).toBeNull();
    expect(countdownLabel(NOW, NOW)).toBeNull();
  });
});

describe("parseFilters", () => {
  it("reads valid values", () => {
    expect(
      parseFilters({
        q: " tournoi ",
        sport: "Football",
        lieu: "Libreville",
        du: "2026-12-01",
        au: "2026-12-31",
        age: "13",
        dispo: "open",
        page: "2",
      }),
    ).toEqual({
      q: "tournoi",
      sport: "Football",
      city: "Libreville",
      from: "2026-12-01",
      to: "2026-12-31",
      age: 13,
      availability: "open",
      page: 2,
    });
  });

  it("ignores anything unusable instead of failing", () => {
    expect(parseFilters({ du: "2026-02-30", au: "demain", age: "-3", dispo: "tout", page: "abc" })).toEqual(
      emptyFilters,
    );
    expect(parseFilters({ age: "1000", page: "0" })).toEqual(emptyFilters);
    expect(parseFilters({})).toEqual(emptyFilters);
  });

  it("takes the first value of a repeated parameter and bounds the text", () => {
    expect(parseFilters({ q: ["un", "deux"] }).q).toBe("un");
    expect(parseFilters({ q: "x".repeat(500) }).q).toHaveLength(60);
    expect(parseFilters({ q: "a\u0000b\nc   d" }).q).toBe("a b c d");
  });

  it("caps the page number", () => {
    expect(parseFilters({ page: "999" }).page).toBe(500);
  });

  it("counts active filters (not the page) and round-trips through the query string", () => {
    const filters = parseFilters({ q: "foot", sport: "Basketball", age: "9", page: "3" });
    expect(activeFilterCount(filters)).toBe(3);
    expect(toSearchString(filters)).toBe("?q=foot&sport=Basketball&age=9&page=3");
    expect(parseFilters(Object.fromEntries(new URLSearchParams(toSearchString(filters))))).toEqual(filters);
    expect(toSearchString(emptyFilters)).toBe("");
    expect(toSearchString(filters, { page: 1 })).toBe("?q=foot&sport=Basketball&age=9");
  });
});

describe("filterEvents", () => {
  const football = event();
  const basket = event({
    id: "e2",
    slug: "open-basket",
    name: "Open de basketball (complet)",
    sport: "Basketball",
    venue: "Gymnase municipal, Port-Gentil",
    categories: [
      category({ ageMin: 15, ageMax: 17, remaining: 0 }),
      category({ id: "c9", ageMin: 23, ageMax: null, remaining: 0 }),
    ],
    sessions: [{ id: "s2", name: "Dimanche", startsAt: day(20), endsAt: day(20, 18) }],
  });
  const all = [football, basket];
  const f = (partial: Partial<typeof emptyFilters>) => ({ ...emptyFilters, ...partial });

  it("searches names without caring for case or accents", () => {
    expect(filterEvents(all, f({ q: "TOURNOI" }), NOW)).toEqual([football]);
    expect(filterEvents(all, f({ q: "complet" }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ q: "ouverts" }), NOW)).toEqual([]);
  });

  it("filters by sport and by place", () => {
    expect(filterEvents(all, f({ sport: "basketball" }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ city: "port gentil" }), NOW)).toEqual([]);
    expect(filterEvents(all, f({ city: "port-gentil" }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ city: "amitie" }), NOW)).toEqual([football]);
  });

  it("filters by dates: any session in the interval", () => {
    expect(filterEvents(all, f({ from: "2026-12-30" }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ to: "2026-12-26" }), NOW)).toEqual([football]);
    expect(filterEvents(all, f({ from: "2026-12-24", to: "2026-12-24" }), NOW)).toEqual([football]);
    expect(filterEvents([event({ sessions: [] })], f({ from: "2026-01-01" }), NOW)).toEqual([]);
  });

  it("filters by age with open-ended categories", () => {
    expect(filterEvents(all, f({ age: 13 }), NOW)).toEqual([football]);
    expect(filterEvents(all, f({ age: 16 }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ age: 40 }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ age: 5 }), NOW)).toEqual([]);
  });

  it("filters by availability", () => {
    expect(filterEvents(all, f({ availability: "open" }), NOW)).toEqual([football]);
    expect(filterEvents(all, f({ availability: "full" }), NOW)).toEqual([basket]);
    expect(filterEvents(all, f({ availability: "soon" }), NOW)).toEqual([]);
  });

  it("combines every filter", () => {
    expect(filterEvents(all, f({ sport: "football", age: 13, availability: "open", q: "jeunes" }), NOW)).toEqual([
      football,
    ]);
    expect(filterEvents(all, f({ sport: "football", age: 16 }), NOW)).toEqual([]);
  });
});

describe("sortEvents, paginate, listSports", () => {
  const upcoming = event({
    id: "a",
    name: "B soon",
    sessions: [{ id: "1", name: "x", startsAt: day(3), endsAt: day(3, 12) }],
  });
  const later = event({
    id: "b",
    name: "A later",
    sessions: [{ id: "2", name: "x", startsAt: day(9), endsAt: day(9, 12) }],
  });
  const past = event({
    id: "c",
    name: "Past",
    sessions: [{ id: "3", name: "x", startsAt: day(-9), endsAt: day(-9, 12) }],
  });
  const older = event({
    id: "d",
    name: "Older",
    sessions: [{ id: "4", name: "x", startsAt: day(-30), endsAt: day(-30, 12) }],
  });
  const undated = event({ id: "e", name: "Undated", sessions: [] });

  it("lists upcoming events soonest first, then past events most recent first, then undated ones", () => {
    expect(sortEvents([undated, older, later, past, upcoming], NOW).map((e) => e.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  it("does not mutate its input", () => {
    const input = [later, upcoming];
    sortEvents(input, NOW);
    expect(input.map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("paginates and falls back to the last page for a page past the end", () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect(paginate(items, 1)).toMatchObject({ page: 1, pages: 3, total: 20 });
    expect(paginate(items, 1).items).toHaveLength(PAGE_SIZE);
    expect(paginate(items, 3).items).toEqual([18, 19]);
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate([], 4)).toEqual({ items: [], page: 1, pages: 1, total: 0 });
  });

  it("lists distinct sports once, whatever the case or accents", () => {
    const sports = listSports([
      event({ sport: "Football" }),
      event({ sport: "football" }),
      event({ sport: "Éveil sportif" }),
      event({ sport: "Basketball" }),
    ]);
    expect(sports).toEqual(["Basketball", "Éveil sportif", "Football"]);
  });

  it("folds accents and case", () => {
    expect(fold("  Éveil   Sportif ")).toBe("eveil sportif");
  });
});

describe("share helpers", () => {
  it("builds paths and absolute URLs", () => {
    expect(eventPath("tournoi-jeunes")).toBe("/evenements/tournoi-jeunes");
    expect(shortPath("tournoi-jeunes")).toBe("/e/tournoi-jeunes");
    expect(absoluteUrl(shortPath("a-b"), "https://event.example")).toBe("https://event.example/e/a-b");
    expect(registrationPath("tournoi-jeunes")).toBe("/evenements/tournoi-jeunes/inscription");
  });

  it("accepts real slugs only", () => {
    expect(isSlug("tournoi-jeunes-2026")).toBe(true);
    for (const bad of ["ab", "", "A-b", "a_b", "a--b", "-ab", "ab-", "a b", "../etc", "a".repeat(81), "é-é-é"]) {
      expect(isSlug(bad)).toBe(false);
    }
  });

  it("encodes the WhatsApp text", () => {
    const text = shareText(event(), "https://event.example/e/tournoi-jeunes");
    expect(text).toContain("Tournoi des jeunes");
    expect(text).toContain("https://event.example/e/tournoi-jeunes");
    const url = whatsappShareUrl(text);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.slice("https://wa.me/?text=".length))).toBe(text);
    expect(whatsappShareUrl("a&b=c d")).toBe("https://wa.me/?text=a%26b%3Dc%20d");
  });

  it("keeps hostile text inert in the share URL", () => {
    const hostile = event({ name: '"><script>alert(1)</script>' });
    const url = whatsappShareUrl(shareText(hostile, "https://event.example/e/x-y"));
    expect(url).not.toContain("<");
    expect(url).not.toContain(">");
    expect(url).not.toContain('"');
  });

  it("writes a description for link previews", () => {
    expect(metaDescription(event({ description: "Un  tournoi\npour les jeunes." }))).toBe(
      "Un tournoi pour les jeunes.",
    );
    const long = metaDescription(event({ description: `${"mot ".repeat(80)}fin` }));
    expect(long.length).toBeLessThanOrEqual(156);
    expect(long.endsWith("…")).toBe(true);
    expect(metaDescription(event({ description: "" }))).toContain("Football");
  });

  it("only links https URLs", () => {
    expect(safeHttpsUrl("https://maps.example/itineraire")).toBe("https://maps.example/itineraire");
    expect(safeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpsUrl("http://maps.example")).toBeNull();
    expect(safeHttpsUrl("not a url")).toBeNull();
    expect(safeHttpsUrl(null)).toBeNull();
  });
});
