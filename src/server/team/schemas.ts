import { z } from "zod";

/** Organization-wide roles a manager may hand out to their team (never the platform administrator or a door agent). */
export const teamRoles = ["event_manager", "finance", "document_verifier", "communication"] as const;
const uuid = z.uuid();
const role = z.enum(teamRoles);

export const teamAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    organizationId: uuid,
    email: z.email().max(254),
    firstName: z.string().trim().max(60).optional(),
    lastName: z.string().trim().max(60).optional(),
    role,
  }),
  z.object({ action: z.literal("change_role"), memberId: uuid, role }),
  z.object({ action: z.literal("revoke"), memberId: uuid }),
]);
export type TeamAction = z.infer<typeof teamAction>;
export type TeamResult = { ok: true; created?: boolean; temporaryPassword?: string };
