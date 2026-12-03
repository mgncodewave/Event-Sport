import type { AgeCalculation } from "@/lib/age";
import type { DocumentType } from "./constants";

/** One line of the queue (S13). */
export interface QueueRow {
  registrationId: string;
  participantName: string;
  categoryLabel: string;
  isMinor: boolean;
  ageAtReference: number;
  pendingCount: number;
  refusals: number;
  waitingSince: string | null;
}

export interface ReviewDocument {
  id: string;
  type: DocumentType;
  status: "pending" | "approved" | "rejected";
  uploadedAt: string;
  contentType: "image/jpeg" | "application/pdf" | null;
  rejectionCode: string | null;
  rejectionComment: string | null;
}

/** One file as the verifier sees it (S14): what was declared, the papers, who the parent is. */
export interface ReviewFile {
  registrationId: string;
  status: string;
  participant: { firstName: string; lastName: string; birthDate: string; isMinor: boolean; ageAtReference: number };
  category: { label: string; ageMin: number; ageMax: number | null };
  ageRule: { referenceDate: string; calculation: AgeCalculation };
  guardian: { name: string; relationship: string; status: string } | null;
  requiredTypes: DocumentType[];
  documents: ReviewDocument[];
  refusals: number;
  escalated: boolean;
}
