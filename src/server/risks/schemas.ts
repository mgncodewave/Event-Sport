import { z } from "zod";

const uuid = z.uuid();
const rating = z.number().int().min(1).max(5);

export const instantiateBody = z.object({ eventId: uuid });

export const riskAddBody = z.object({
  eventId: uuid,
  category: z.string().trim().min(2).max(40),
  title: z.string().trim().min(3).max(200),
  probability: rating,
  impact: rating,
  prevention: z.string().trim().max(600).default(""),
  planB: z.string().trim().max(600).default(""),
});

export const riskUpdateBody = z.object({
  probability: rating.optional(),
  impact: rating.optional(),
  status: z.enum(["open", "mitigating", "accepted", "closed"]).optional(),
  note: z.string().trim().max(500).optional(),
});

export const incidentCreateBody = z.object({
  eventId: uuid,
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).optional(),
  severity: z.enum(["low", "medium", "high", "critical"]),
  riskId: uuid.optional(),
});

export const incidentResolveBody = z.object({ resolution: z.string().trim().min(3).max(500) });
