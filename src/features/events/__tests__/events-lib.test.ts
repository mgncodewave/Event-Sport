import { describe, expect, it } from "vitest";
import { toCalendarDate } from "@/lib/dates";
import { categoriesFor, formatAgeRange } from "../categories";
import { categoryBands, categoryCases } from "../category.cases";
import { defaultCategories, hasRulesPlaceholders, rulesTemplate } from "../defaults";
import { isValidSlug, slugCandidate, slugify } from "../slug";
import { registrationState, type RegistrationWindow } from "../status";

describe("categoriesFor (twin of compute_category, same cases as pgTAP 0008)", () => {
  it.each(categoryCases)("$label", ({ birth, sex, rules, expected }) => {
    const match = categoriesFor(rules, birth, sex, categoryBands);
    expect((match?.categories ?? []).map((c) => c.label)).toEqual(expected);
  });

  it("refuses an event without session", () => {
    expect(() =>
      categoriesFor(
        { ageReferenceMode: "first_match", ageCalculation: "completed_years", firstSessionStart: null },
        toCalendarDate("2012-01-01"),
        "male",
        categoryBands,
      ),
    ).toThrow("event_without_session");
  });

  it("returns the age with the matches", () => {
    const [first] = categoryCases;
    const match = categoriesFor(first!.rules, first!.birth, first!.sex, categoryBands);
    expect(match?.age).toBe(14);
  });
});

describe("default age grid (Weekend Cup 2026)", () => {
  it("is the announced one: U7 à U9 means 7 to 9 years, and so on up to 23", () => {
    expect(defaultCategories.slice(0, 5).map((c) => [c.label, c.ageMin, c.ageMax])).toEqual([
      ["U7 à U9", 7, 9],
      ["U10 à U12", 10, 12],
      ["U13 à U15", 13, 15],
      ["U16 à U18", 16, 18],
      ["U19 à U23", 19, 23],
    ]);
  });

  it("covers every age from 7 without hole or overlap, ending open", () => {
    let next = 7;
    for (const category of defaultCategories) {
      expect(category.ageMin).toBe(next);
      if (category.ageMax === null) {
        expect(category).toBe(defaultCategories[defaultCategories.length - 1]);
        return;
      }
      next = category.ageMax + 1;
    }
    throw new Error("the last category must have no maximum age");
  });
});

describe("formatAgeRange", () => {
  it.each([
    [12, 14, "12 à 14 ans"],
    [23, null, "23 ans et plus"],
    [8, 8, "8 ans"],
  ])("%s-%s", (min, max, expected) => expect(formatAgeRange(min, max)).toBe(expected));
});

describe("rules template", () => {
  it("lists the nine points of annexe C and is flagged as incomplete", () => {
    expect(rulesTemplate.match(/^\d\. /gm)).toHaveLength(9);
    expect(hasRulesPlaceholders(rulesTemplate)).toBe(true);
    expect(hasRulesPlaceholders("Article 1 : tout est écrit.")).toBe(false);
  });
});

describe("slug", () => {
  it.each([
    ["Tournoi des Jeunes de Libreville 2026", "tournoi-des-jeunes-de-libreville-2026"],
    ["  Coupe  d’été : Œuvre & Cœur !  ", "coupe-d-ete-oeuvre-coeur"],
    ["Événement spécial à Port-Gentil", "evenement-special-a-port-gentil"],
  ])("slugify(%j)", (input, expected) => {
    expect(slugify(input)).toBe(expected);
    expect(isValidSlug(expected)).toBe(true);
  });

  it("never exceeds 80 characters and never ends with a hyphen", () => {
    const slug = slugify(`${"a".repeat(79)} bbb`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("rejects what the database constraint rejects", () => {
    for (const bad of ["ab", "-abc", "abc-", "a--b", "ABC", "a b c", "é-é-é", "a".repeat(81)]) {
      expect(isValidSlug(bad)).toBe(false);
    }
  });

  it("builds numbered candidates inside the length limit", () => {
    expect(slugCandidate("mon-event", 1)).toBe("mon-event");
    expect(slugCandidate("mon-event", 3)).toBe("mon-event-3");
    expect(slugCandidate("a".repeat(80), 12).length).toBe(80);
    expect(isValidSlug(slugCandidate("a".repeat(80), 12))).toBe(true);
  });
});

describe("registrationState (twin of event_registration_state)", () => {
  const at = (iso: string) => new Date(iso);
  const base: RegistrationWindow = {
    status: "public",
    registrationOpensAt: null,
    registrationClosesAt: null,
    registrationOverrideUntil: null,
    firstSessionStart: at("2026-12-05T07:00:00Z"),
  };
  const now = at("2026-12-01T10:00:00Z");

  it("is unavailable for a draft and final for cancelled or closed", () => {
    expect(registrationState({ ...base, status: "draft" }, now)).toBe("unavailable");
    expect(registrationState({ ...base, status: "cancelled" }, now)).toBe("cancelled");
    expect(registrationState({ ...base, status: "closed" }, now)).toBe("closed");
  });

  it("compares dates: not open, open, closed", () => {
    const opens = at("2026-12-02T08:00:00Z");
    expect(registrationState({ ...base, registrationOpensAt: opens }, now)).toBe("not_open");
    expect(registrationState({ ...base, registrationOpensAt: opens }, at("2026-12-02T08:00:00Z"))).toBe("open");
    const closes = at("2026-12-03T08:00:00Z");
    expect(registrationState({ ...base, registrationClosesAt: closes }, at("2026-12-03T07:59:59Z"))).toBe("open");
    expect(registrationState({ ...base, registrationClosesAt: closes }, closes)).toBe("closed");
  });

  it("closes at the first session when no closing date is set", () => {
    expect(registrationState(base, at("2026-12-05T06:59:59Z"))).toBe("open");
    expect(registrationState(base, at("2026-12-05T07:00:00Z"))).toBe("closed");
  });

  it("the waiver only postpones the closing", () => {
    const closes = at("2026-12-03T08:00:00Z");
    const later = at("2026-12-04T08:00:00Z");
    expect(
      registrationState(
        { ...base, registrationClosesAt: closes, registrationOverrideUntil: later },
        at("2026-12-03T12:00:00Z"),
      ),
    ).toBe("open");
    expect(registrationState({ ...base, registrationClosesAt: closes, registrationOverrideUntil: later }, later)).toBe(
      "closed",
    );
    // An override earlier than the closing date never shortens it.
    expect(
      registrationState(
        { ...base, registrationClosesAt: later, registrationOverrideUntil: closes },
        at("2026-12-03T12:00:00Z"),
      ),
    ).toBe("open");
  });
});
