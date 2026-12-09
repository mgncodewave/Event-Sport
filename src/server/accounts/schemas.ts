import { z } from "zod";

/** Organization-wide roles a platform admin may hand out (never 'participant' or the door agent role). */
export const staffRoles = ["event_manager", "finance", "document_verifier", "communication", "platform_admin"] as const;
const uuid = z.uuid();
const role = z.enum(staffRoles);

export const accountAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("grant"),
    identifier: z.string().trim().min(5).max(120),
    organizationId: uuid,
    role,
  }),
  z.object({ action: z.literal("change_role"), memberId: uuid, role }),
  z.object({ action: z.literal("revoke"), memberId: uuid }),
  z.object({ action: z.literal("suspend"), profileId: uuid, reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("reinstate"), profileId: uuid }),
]);
export type AccountAction = z.infer<typeof accountAction>;
