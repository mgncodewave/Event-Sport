import { z } from "zod";

const uuid = z.uuid();

export const enrolBody = z.object({
  eventId: uuid,
  label: z.string().trim().min(1).max(60),
});

export const scanBody = z.object({
  scanId: uuid,
  ticketId: uuid.nullable(),
  sessionId: uuid.nullable(),
  gate: z.string().trim().min(1).max(40),
  scannedAt: z.iso.datetime({ offset: true }),
  kind: z.enum(["scan", "override"]),
  note: z.string().trim().max(300).nullable(),
});

export const syncBody = z.object({
  deviceId: uuid,
  clockOffsetMs: z.number().int().min(-86_400_000).max(86_400_000).nullable(),
  scans: z.array(scanBody).max(200),
});

/** A supervisor PIN is 4 to 8 digits: typed with one hand on a phone, never reused elsewhere. */
export const supervisorPinBody = z.object({
  eventId: uuid,
  pin: z.string().regex(/^\d{4,8}$/),
});

export const resolveIncidentBody = z.object({ resolution: z.string().trim().min(3).max(300) });
