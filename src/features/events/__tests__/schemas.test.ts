import { describe, expect, it } from "vitest";
import { defaultDocuments } from "../defaults";
import {
  categoriesPayload,
  emptyCategory,
  sessionsPayload,
  toCategoriesValues,
  toInfoValues,
  type CategoryRow,
  type EventRow,
} from "../payloads";
import { categoriesSchema, createEventSchema, fieldErrors, infoSchema, reasonSchema, rulesSchema } from "../schemas";
import type { CategoriesValues, InfoValues } from "../types";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY_ID = "22222222-2222-4222-8222-222222222222";

const info: InfoValues = {
  name: "  Tournoi des jeunes  ",
  slug: "tournoi-des-jeunes",
  sport: "Football",
  description: "Un tournoi.",
  venue: "Stade, Libreville",
  venueMapUrl: "",
  registrationOpensAt: "2026-12-01T08:00",
  registrationClosesAt: "2026-12-04T18:00",
  cashHoldHours: "48",
  sessions: [{ key: "k1", name: "Samedi", startsAt: "2026-12-05T09:00", endsAt: "2026-12-05T17:00" }],
};

const categories: CategoriesValues = {
  ageReferenceMode: "first_match",
  ageCalculation: "completed_years",
  refundCutoffDays: "7",
  refundBeforeCutoff: "minus_operator_fees",
  refundAfterCutoff: "none",
  refundMedicalException: true,
  categories: [emptyCategory({ label: "U13 à U15", ageMin: "12", ageMax: "14", quota: "40", price: "5 000" })],
};

function errors(result: { success: boolean; error?: import("zod").ZodError }) {
  return result.success ? {} : fieldErrors(result.error!);
}

describe("infoSchema", () => {
  it.each(["0", "337", "", "abc", "1.5", "-4"])("refuses a desk hold of %j hours", (cashHoldHours) => {
    expect(infoSchema.safeParse({ ...info, cashHoldHours }).success).toBe(false);
  });

  it.each(["1", "48", "336"])("accepts a desk hold of %j hours", (cashHoldHours) => {
    expect(infoSchema.parse({ ...info, cashHoldHours }).cashHoldHours).toBe(Number(cashHoldHours));
  });

  it("accepts a complete step 1 and trims text", () => {
    const parsed = infoSchema.parse(info);
    expect(parsed.name).toBe("Tournoi des jeunes");
    expect(parsed.venueMapUrl).toBeNull();
    expect(parsed.sessions).toHaveLength(1);
  });

  it("flags each invalid field with its own message", () => {
    const result = infoSchema.safeParse({
      ...info,
      name: "ab",
      slug: "Pas valide",
      sport: "x",
      venueMapUrl: "http://exemple.org",
      registrationClosesAt: "2026-11-30T08:00",
      sessions: [{ key: "k", name: "", startsAt: "2026-12-05T17:00", endsAt: "2026-12-05T09:00" }],
    });
    expect(Object.keys(errors(result)).sort()).toEqual(
      ["name", "registrationClosesAt", "sessions.0.endsAt", "sessions.0.name", "slug", "sport", "venueMapUrl"].sort(),
    );
  });

  it("rejects an impossible date and more than 20 sessions", () => {
    expect(errors(infoSchema.safeParse({ ...info, registrationOpensAt: "2026-02-30T10:00" }))).toHaveProperty(
      "registrationOpensAt",
    );
    const many = Array.from({ length: 21 }, (_, i) => ({
      key: `k${i}`,
      name: `S${i}`,
      startsAt: "2026-12-05T09:00",
      endsAt: "2026-12-05T10:00",
    }));
    expect(errors(infoSchema.safeParse({ ...info, sessions: many }))).toHaveProperty("sessions");
  });

  it("allows a session that ends after midnight", () => {
    const night = { key: "n", name: "Nocturne", startsAt: "2026-12-05T22:00", endsAt: "2026-12-06T01:00" };
    expect(infoSchema.safeParse({ ...info, sessions: [night] }).success).toBe(true);
  });
});

describe("categoriesSchema", () => {
  it("parses prices and quotas into integers (RG-07)", () => {
    const parsed = categoriesSchema.parse(categories);
    expect(parsed.categories[0]).toMatchObject({ ageMin: 12, ageMax: 14, quota: 40, price: 5000, deadline: null });
    expect(parsed.refundCutoffDays).toBe(7);
  });

  it.each(["12,5", "abc", "", "-100", "5000.50"])("refuses the price %j", (price) => {
    const result = categoriesSchema.safeParse({ ...categories, categories: [{ ...categories.categories[0]!, price }] });
    expect(errors(result)).toHaveProperty("categories.0.price");
  });

  it("accepts a free category and an open-ended age range", () => {
    const category = { ...categories.categories[0]!, price: "0", ageMax: "", quota: "0" };
    const parsed = categoriesSchema.parse({ ...categories, categories: [category] });
    expect(parsed.categories[0]).toMatchObject({ price: 0, ageMax: null, quota: 0 });
  });

  it("checks age order and duplicate labels (case-insensitive)", () => {
    const a = categories.categories[0]!;
    const result = categoriesSchema.safeParse({
      ...categories,
      categories: [
        { ...a, ageMin: "15", ageMax: "10" },
        { ...a, key: "other", label: "u13 à u15" },
      ],
    });
    const found = errors(result);
    expect(found["categories.0.ageMax"]).toBeDefined();
    expect(found["categories.1.label"]).toBeDefined();
  });

  it("bounds every number the database bounds", () => {
    const a = categories.categories[0]!;
    for (const patch of [{ ageMin: "100" }, { quota: "100001" }, { price: "10000001" }]) {
      expect(categoriesSchema.safeParse({ ...categories, categories: [{ ...a, ...patch }] }).success).toBe(false);
    }
    expect(categoriesSchema.safeParse({ ...categories, refundCutoffDays: "91" }).success).toBe(false);
  });
});

describe("other schemas", () => {
  it("rules need text, reasons need 10 to 500 characters", () => {
    expect(rulesSchema.safeParse({ body: "  " }).success).toBe(false);
    expect(rulesSchema.parse({ body: " Article 1 " }).body).toBe("Article 1");
    expect(reasonSchema.safeParse("trop bref").success).toBe(false);
    expect(reasonSchema.safeParse("Un motif assez long").success).toBe(true);
    expect(reasonSchema.safeParse("x".repeat(501)).success).toBe(false);
  });

  it("creation needs a name and a sport", () => {
    expect(createEventSchema.safeParse({ name: "Open", sport: "Basket" }).success).toBe(true);
    expect(createEventSchema.safeParse({ name: "Op", sport: "B" }).success).toBe(false);
  });
});

describe("payloads", () => {
  it("converts Libreville wall times to UTC instants", () => {
    const [session] = sessionsPayload(infoSchema.parse(info).sessions);
    expect(session).toEqual({
      id: null,
      name: "Samedi",
      starts_at: "2026-12-05T08:00:00.000Z",
      ends_at: "2026-12-05T16:00:00.000Z",
    });
  });

  it("lists only the required documents of a category", () => {
    const [category] = categoriesPayload(categoriesSchema.parse(categories).categories);
    expect(category?.documents).toEqual([
      { type: "identity", applies_to: "all" },
      { type: "parental_authorization", applies_to: "minors" },
    ]);
    expect(defaultDocuments.identity).toBe("all");
    expect(category).toMatchObject({ price_fcfa: 5000, team_price_fcfa: null, level: null });
  });

  it("round-trips database rows through form values", () => {
    const event: EventRow = {
      name: "Tournoi",
      slug: "tournoi",
      sport: "Football",
      description: "",
      venue: "Stade",
      venue_map_url: "https://exemple.org/x",
      registration_opens_at: "2026-12-01T07:00:00Z",
      registration_closes_at: null,
      cash_hold_hours: 24,
      age_reference_mode: "jan_1",
      age_calculation: "birth_year",
      refund_cutoff_days: 3,
      refund_before_cutoff: "full",
      refund_after_cutoff: "none",
      refund_medical_exception: false,
    };
    const infoValues = toInfoValues(event, [
      { id: SESSION_ID, name: "Samedi", starts_at: "2026-12-05T23:30:00Z", ends_at: "2026-12-06T05:00:00Z" },
    ]);
    expect(infoValues.registrationOpensAt).toBe("2026-12-01T08:00");
    expect(infoValues.cashHoldHours).toBe("24");
    expect(infoValues.sessions[0]).toMatchObject({
      id: SESSION_ID,
      startsAt: "2026-12-06T00:30",
      endsAt: "2026-12-06T06:00",
    });
    const row: CategoryRow = {
      id: CATEGORY_ID,
      label: "Seniors",
      age_min: 23,
      age_max: null,
      sex: "any",
      level: null,
      quota: 10,
      price_fcfa: 2500,
      registration_deadline: null,
    };
    const values = toCategoriesValues(
      event,
      [row],
      [{ category_id: CATEGORY_ID, type: "identity", applies_to: "all" }],
    );
    expect(values.categories[0]).toMatchObject({
      ageMax: "",
      price: "2500",
      documents: { identity: "all", photo: "none" },
    });
    expect(categoriesSchema.safeParse(values).success).toBe(true);
    expect(infoSchema.safeParse(infoValues).success).toBe(true);
  });
});
