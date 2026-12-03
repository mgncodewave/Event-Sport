import { z } from "zod";

/** The only things the browser sends: identifiers, ticked boxes and one free text. Price, category rules and age never. */
export const startSchema = z.object({
  eventId: z.uuid(),
  participantId: z.uuid(),
  categoryId: z.uuid(),
});

export const INTENTS = ["save", "online", "cash"] as const;
export type Intent = (typeof INTENTS)[number];

export const HEALTH_MAX = 500;

export const submitSchema = z.object({
  registrationId: z.uuid(),
  categoryId: z.uuid(),
  acceptRules: z.boolean(),
  consentParticipation: z.boolean(),
  consentImage: z.boolean(),
  consentHealth: z.boolean(),
  healthInfo: z.string().max(HEALTH_MAX).default(""),
  intent: z.enum(INTENTS),
});
export type SubmitInput = z.input<typeof submitSchema>;

/** "participantId|categoryId" as one radio value of the start form. */
export function splitChoice(value: string): { participantId: string; categoryId: string } | null {
  const [participantId, categoryId, extra] = value.split("|");
  if (!participantId || !categoryId || extra !== undefined) return null;
  return { participantId, categoryId };
}
