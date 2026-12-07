import { z } from "zod";
import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES, DOCUMENT_TYPES, REJECTION_CODES } from "./constants";

export const uploadUrlSchema = z.object({
  registrationId: z.uuid(),
  type: z.enum(DOCUMENT_TYPES),
  contentType: z.enum(DOCUMENT_MIME_TYPES),
  size: z.number().int().min(1).max(DOCUMENT_MAX_BYTES),
});
export type UploadUrlInput = z.infer<typeof uploadUrlSchema>;

export const finalizeSchema = z.object({ documentId: z.uuid() });

export const decisionSchema = z
  .object({
    documentId: z.uuid(),
    decision: z.enum(["approve", "reject"]),
    reasonCode: z.enum(REJECTION_CODES).optional(),
    comment: z.string().trim().max(300).optional(),
    confirmGuardian: z.boolean().optional(),
  })
  .refine((value) => value.decision === "approve" || value.reasonCode !== undefined, {
    path: ["reasonCode"],
    message: "reason_required",
  });
export type DecisionInput = z.infer<typeof decisionSchema>;
