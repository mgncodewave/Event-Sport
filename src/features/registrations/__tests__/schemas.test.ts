import { describe, expect, it } from "vitest";
import { HEALTH_MAX, splitChoice, startSchema, submitSchema } from "../schemas";

const ID = "3f2a9c1e-5b7d-4e8a-9c1f-2a3b4c5d6e7f";
const ID2 = "4a3b0d2f-6c8e-4f9b-8d2a-3b4c5d6e7f80";

describe("what the browser may send (T07)", () => {
  it("accepts identifiers for the start step and nothing else", () => {
    const parsed = startSchema.parse({ eventId: ID, participantId: ID2, categoryId: ID, price: 0, status: "paid" });
    expect(Object.keys(parsed).sort()).toEqual(["categoryId", "eventId", "participantId"]);
  });

  it("drops a price, a status or an age sent with the form", () => {
    const parsed = submitSchema.parse({
      registrationId: ID,
      categoryId: ID2,
      acceptRules: true,
      consentParticipation: false,
      consentImage: false,
      consentHealth: false,
      healthInfo: "",
      intent: "online",
      amountFcfa: 0,
      status: "validated",
      ageAtReference: 12,
    });
    expect(parsed).not.toHaveProperty("amountFcfa");
    expect(parsed).not.toHaveProperty("status");
    expect(parsed).not.toHaveProperty("ageAtReference");
  });

  it("rejects an unknown intent and a note that is too long", () => {
    const base = {
      registrationId: ID,
      categoryId: ID2,
      acceptRules: true,
      consentParticipation: false,
      consentImage: false,
      consentHealth: true,
    };
    expect(submitSchema.safeParse({ ...base, intent: "validated" }).success).toBe(false);
    expect(submitSchema.safeParse({ ...base, intent: "cash", healthInfo: "x".repeat(HEALTH_MAX + 1) }).success).toBe(
      false,
    );
    expect(submitSchema.safeParse({ ...base, intent: "cash", healthInfo: "x".repeat(HEALTH_MAX) }).success).toBe(true);
  });

  it("rejects an identifier that is not a uuid", () => {
    expect(startSchema.safeParse({ eventId: "1; drop table", participantId: ID, categoryId: ID2 }).success).toBe(false);
  });

  it("splits the radio value of the start form", () => {
    expect(splitChoice(`${ID}|${ID2}`)).toEqual({ participantId: ID, categoryId: ID2 });
    for (const bad of ["", ID, `${ID}|`, `|${ID}`, `${ID}|${ID2}|x`]) expect(splitChoice(bad)).toBeNull();
  });
});
