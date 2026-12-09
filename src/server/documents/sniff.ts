import type { DocumentMime } from "@/features/documents/constants";

export type FileKind = "jpeg" | "png" | "webp" | "pdf";

export const KIND_MIME: Record<FileKind, DocumentMime> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((byte, i) => bytes[offset + i] === byte);

/**
 * What the file REALLY is, from its first bytes: never the extension, never the type the browser claims (T13).
 * A file that starts with something else is not one of the four accepted kinds, whatever it pretends to be.
 */
export function detectKind(bytes: Uint8Array): FileKind | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // "%PDF-" at offset 0, nowhere else
  return null;
}
