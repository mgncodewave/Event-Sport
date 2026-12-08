import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mapCheckinError } from "../service";
import { enrolBody, supervisorPinBody, syncBody } from "../schemas";

const scan = () => ({
  scanId: randomUUID(),
  ticketId: randomUUID(),
  sessionId: randomUUID(),
  gate: "A",
  scannedAt: "2026-12-20T09:00:00.000Z",
  kind: "scan" as const,
  note: null,
});

describe("door API errors", () => {
  it("tells the phone why it is cut off, and nothing else", () => {
    expect(mapCheckinError({ message: "device_revoked", code: "42501" }).toBody()).toMatchObject({
      code: "INTERDIT",
      fields: { reason: "device_revoked" },
    });
    expect(mapCheckinError({ message: "role_expired", code: "42501" }).toBody()).toMatchObject({
      fields: { reason: "role_expired" },
    });
    expect(mapCheckinError({ message: "device_unknown", code: "P0002" }).toBody()).toMatchObject({
      code: "INTROUVABLE",
    });
    expect(mapCheckinError({ code: "XX000", message: "secret detail" }).toBody()).toEqual({
      code: "ERREUR_INTERNE",
      message: expect.not.stringContaining("secret"),
      action: "reessayer",
    });
  });
});

describe("door API inputs", () => {
  it("accepts a batch of 200 scans and refuses 201", () => {
    const device = randomUUID();
    expect(
      syncBody.safeParse({ deviceId: device, clockOffsetMs: 0, scans: Array.from({ length: 200 }, scan) }).success,
    ).toBe(true);
    expect(
      syncBody.safeParse({ deviceId: device, clockOffsetMs: 0, scans: Array.from({ length: 201 }, scan) }).success,
    ).toBe(false);
  });
  it("refuses a scan that is not an identifier, a date or a known kind", () => {
    const device = randomUUID();
    for (const bad of [{ scanId: "nope" }, { scannedAt: "yesterday" }, { kind: "delete" }, { gate: "" }]) {
      expect(
        syncBody.safeParse({ deviceId: device, clockOffsetMs: null, scans: [{ ...scan(), ...bad }] }).success,
      ).toBe(false);
    }
  });
  it("keeps the supervisor PIN to 4 to 8 digits", () => {
    const eventId = randomUUID();
    expect(supervisorPinBody.safeParse({ eventId, pin: "1234" }).success).toBe(true);
    for (const pin of ["123", "123456789", "12a4", "      "])
      expect(supervisorPinBody.safeParse({ eventId, pin }).success).toBe(false);
  });
  it("names a phone", () => {
    expect(enrolBody.safeParse({ eventId: randomUUID(), label: "  " }).success).toBe(false);
  });
});
