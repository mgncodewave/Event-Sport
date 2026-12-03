/*
 * Rules of the documents module shared by the server (which enforces them) and the screens (which only explain them).
 * The database has the same limits (supabase/migrations/20261206090000_documents.sql): a screen never decides.
 */

export const DOCUMENT_BUCKET = "documents";

/** Upper bound of one deposit, checked by the browser, the bucket, the database and the server (T13: nothing "50 Mo"). */
export const DOCUMENT_MAX_BYTES = 8 * 1024 * 1024;
export const DOCUMENT_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type DocumentMime = (typeof DOCUMENT_MIME_TYPES)[number];

export const DOCUMENT_TYPES = ["identity", "parental_authorization", "medical_certificate", "photo"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Reasons a verifier picks from (RG-14: a refusal always has a reason). */
export const REJECTION_CODES = [
  "unreadable",
  "wrong_document",
  "name_mismatch",
  "birth_date_mismatch",
  "expired",
  "signature_missing",
  "incomplete",
  "other",
] as const;
export type RejectionCode = (typeof REJECTION_CODES)[number];

/** Seconds a document link given to a verifier stays valid (doc 09 §7.3). */
export const VIEW_LINK_SECONDS = 300;

/** Phones send 3 to 6 MB photos; the browser shrinks them to about this before sending (light on mobile data). */
export const TARGET_UPLOAD_BYTES = 400 * 1024;
export const COMPRESS_MAX_SIDE = 1800;

export const PDF_MAX_PAGES = 5;
/** Longest side of a PDF page we keep, in points: 200 inches, the limit of the PDF 1.7 specification (X1-06). */
export const PDF_MAX_SIDE_POINTS = 14_400;
export const IMAGE_MAX_SIDE = 2400;
export const IMAGE_MIN_SIDE = 300;
export const IMAGE_MAX_PIXELS = 40_000_000;

/** A reviewer may open this many documents an hour (SEC-11). Same value as `private.document_view_quota()`. */
export const VIEW_QUOTA_PER_HOUR = 120;
