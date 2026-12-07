import { PDFDict, PDFDocument, PDFName, PDFStream } from "pdf-lib";
import { PDF_MAX_PAGES, PDF_MAX_SIDE_POINTS } from "@/features/documents/constants";
import { DocumentRefusal } from "./refusal";

/** Names that make a PDF do something on its own. Written in the file as `/JavaScript`, or hidden as `/Java#53cript`. */
const ACTIVE_NAMES = [
  "JavaScript",
  "JS",
  "OpenAction",
  "AA",
  "Launch",
  "EmbeddedFile",
  "EmbeddedFiles",
  "RichMedia",
  "XFA",
  "SubmitForm",
  "ImportData",
  "GoToR",
  "GoToE",
] as const;

const ACTIVE = new Set<string>(ACTIVE_NAMES);

/**
 * The same names, looked up in the objects as the PDF reader understands them: this also finds what a file hides in a
 * compressed object stream, where a text search finds nothing.
 */
function hasActiveObjects(doc: PDFDocument): boolean {
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict = object instanceof PDFStream ? object.dict : object instanceof PDFDict ? object : null;
    if (!dict) continue;
    for (const [key, value] of dict.entries()) {
      if (ACTIVE.has(key.decodeText())) return true;
      if (value instanceof PDFName && ACTIVE.has(value.decodeText())) return true;
    }
  }
  return false;
}

/** Reads the names of a PDF once the `#xx` escapes of names are decoded, so that an escaped name cannot hide. */
function pdfNames(bytes: Uint8Array): Set<string> {
  const text = new TextDecoder("latin1").decode(bytes);
  const names = new Set<string>();
  for (const match of text.matchAll(/\/([^\s/<>[\](){}%]+)/g)) {
    const raw = match[1] ?? "";
    names.add(raw.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
  }
  return names;
}

/**
 * A PDF is kept only when it is a short, readable, unencrypted document without anything active, and what is kept
 * is a NEW file: the pages are copied into an empty document, so the catalog (actions, attachments, forms) and the
 * annotations (links, buttons) of the original are left behind.
 */
export async function sanitizePdf(bytes: Uint8Array): Promise<{ bytes: Uint8Array; contentType: "application/pdf" }> {
  const names = pdfNames(bytes);
  if (names.has("Encrypt")) throw new DocumentRefusal("pdf_encrypted");
  if (ACTIVE_NAMES.some((name) => names.has(name))) throw new DocumentRefusal("pdf_active");

  let source: PDFDocument;
  try {
    source = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
  } catch (error) {
    if (error instanceof Error && /encrypt/i.test(error.message)) throw new DocumentRefusal("pdf_encrypted");
    throw new DocumentRefusal("pdf_invalid");
  }
  let pageCount: number;
  try {
    pageCount = source.getPageCount(); // throws on a file that has the signature but no page tree
  } catch {
    throw new DocumentRefusal("pdf_invalid");
  }
  if (hasActiveObjects(source)) throw new DocumentRefusal("pdf_active");
  if (pageCount < 1) throw new DocumentRefusal("pdf_invalid");
  if (pageCount > PDF_MAX_PAGES) throw new DocumentRefusal("pdf_pages");
  // A page of a million points costs nothing to store but a lot to draw on at every opening (X1-06).
  for (const page of source.getPages()) {
    const { width, height } = page.getSize();
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
      throw new DocumentRefusal("pdf_invalid");
    }
    if (width > PDF_MAX_SIDE_POINTS || height > PDF_MAX_SIDE_POINTS) throw new DocumentRefusal("pdf_page_size");
  }

  try {
    // Cut the links, buttons and page actions off BEFORE copying: what is copied is everything the page points to,
    // and an object that was copied stays in the new file even when the page no longer points to it.
    for (const page of source.getPages()) {
      page.node.delete(PDFName.of("Annots"));
      page.node.delete(PDFName.of("AA"));
    }
    const clean = await PDFDocument.create();
    for (const page of await clean.copyPages(source, source.getPageIndices())) clean.addPage(page);
    clean.setTitle("");
    clean.setAuthor("");
    clean.setSubject("");
    clean.setKeywords([]);
    clean.setCreator("");
    clean.setProducer("");
    return { bytes: await clean.save({ useObjectStreams: false }), contentType: "application/pdf" };
  } catch {
    throw new DocumentRefusal("pdf_invalid");
  }
}
