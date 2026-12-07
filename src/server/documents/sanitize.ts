import { DOCUMENT_MAX_BYTES } from "@/features/documents/constants";
import { sanitizeImage } from "./image";
import { sanitizePdf } from "./pdf";
import { DocumentRefusal } from "./refusal";
import type { ScanProvider } from "./scan";
import { detectKind } from "./sniff";

export interface CleanDocument {
  bytes: Uint8Array;
  contentType: "image/jpeg" | "application/pdf";
  extension: "jpg" | "pdf";
}

/**
 * The one door every deposited file goes through, in this order (T13): size, real kind from the first bytes, the
 * antivirus hook, then a new file written by us (photos re-encoded, PDFs rebuilt). What the browser said about the
 * file, and its name, were never read. Throws `DocumentRefusal`.
 */
export async function sanitizeDocument(bytes: Uint8Array, scanner: ScanProvider): Promise<CleanDocument> {
  if (bytes.length === 0) throw new DocumentRefusal("empty");
  if (bytes.length > DOCUMENT_MAX_BYTES) throw new DocumentRefusal("too_large");
  const kind = detectKind(bytes);
  if (!kind) throw new DocumentRefusal("format");
  if (!(await scanner.scan(bytes)).clean) throw new DocumentRefusal("infected");
  if (kind === "pdf") {
    const clean = await sanitizePdf(bytes);
    return { ...clean, extension: "pdf" };
  }
  const clean = await sanitizeImage(bytes);
  return { ...clean, extension: "jpg" };
}
