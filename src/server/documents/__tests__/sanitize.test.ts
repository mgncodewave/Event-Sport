import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { DOCUMENT_MAX_BYTES } from "@/features/documents/constants";
import { noopScanProvider, type ScanProvider } from "../scan";
import { DocumentRefusal, type RefusalReason } from "../refusal";
import { sanitizeDocument } from "../sanitize";
import { detectKind } from "../sniff";
import { cleanPdf, jpegWithExif, pdfWithJavascript, pdfWithLink, plainPng, text } from "./fixtures";

const refusalOf = async (
  bytes: Uint8Array,
  scanner: ScanProvider = noopScanProvider,
): Promise<RefusalReason | null> => {
  try {
    await sanitizeDocument(bytes, scanner);
    return null;
  } catch (error) {
    if (error instanceof DocumentRefusal) return error.reason;
    throw error;
  }
};

describe("what a file really is (T13)", () => {
  it("recognizes the four kinds from their first bytes", async () => {
    expect(detectKind(await jpegWithExif())).toBe("jpeg");
    expect(detectKind(await plainPng())).toBe("png");
    expect(
      detectKind(
        await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } })
          .webp()
          .toBuffer(),
      ),
    ).toBe("webp");
    expect(detectKind(await cleanPdf())).toBe("pdf");
  });

  it("refuses everything else, whatever the name or the declared type was", () => {
    expect(detectKind(text("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(detectKind(text("GIF89a......"))).toBeNull();
    expect(detectKind(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull(); // a Windows program
    expect(detectKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeNull(); // a zip
    expect(detectKind(text("   %PDF-1.7"))).toBeNull(); // the PDF signature is only valid at offset 0
    expect(detectKind(new Uint8Array(0))).toBeNull();
  });
});

describe("photos are rewritten, nothing of the original container survives (T13, SEC-10)", () => {
  it("removes the GPS position, the device and every tag", async () => {
    const original = await jpegWithExif();
    const before = await sharp(original).metadata();
    expect(before.exif, "the test picture must carry EXIF to prove anything").toBeDefined();
    expect(Buffer.from(original).includes("AppareilExemple")).toBe(true);

    const clean = await sanitizeDocument(original, noopScanProvider);
    expect(clean.contentType).toBe("image/jpeg");
    expect(clean.extension).toBe("jpg");
    const after = await sharp(clean.bytes).metadata();
    expect(after.exif).toBeUndefined();
    expect(after.icc).toBeUndefined();
    const raw = Buffer.from(clean.bytes);
    for (const needle of ["AppareilExemple", "ModeleExemple", "Personne Exemple", "Exif", "GPS"]) {
      expect(raw.includes(needle), needle).toBe(false);
    }
  });

  it("turns the picture upright, then drops the orientation tag", async () => {
    const sideways = await jpegWithExif(800, 400, 6); // a phone held in portrait
    const clean = await sanitizeDocument(sideways, noopScanProvider);
    const meta = await sharp(clean.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([400, 800]);
    expect(meta.orientation).toBeUndefined();
  });

  it("writes a plain JPEG from a PNG or a WebP, even when the name or the claim said otherwise", async () => {
    const clean = await sanitizeDocument(await plainPng(), noopScanProvider);
    expect(detectKind(clean.bytes)).toBe("jpeg");
  });

  it("neutralizes a file with something hidden after the picture (polyglot)", async () => {
    const png = await plainPng();
    const trailer = text("PK\u0003\u0004 hidden archive <script>alert(1)</script>");
    const polyglot = new Uint8Array(png.length + trailer.length);
    polyglot.set(png);
    polyglot.set(trailer, png.length);
    const clean = await sanitizeDocument(polyglot, noopScanProvider);
    const raw = Buffer.from(clean.bytes);
    expect(raw.includes("hidden archive")).toBe(false);
    expect(raw.includes("<script>")).toBe(false);
    expect([...raw.subarray(-2)]).toEqual([0xff, 0xd9]); // ends exactly where a JPEG ends
  });

  it("refuses a file cut short or damaged", async () => {
    const original = await jpegWithExif();
    expect(await refusalOf(original.subarray(0, 2500))).toBe("unreadable");
    const damaged = new Uint8Array(original);
    for (let i = 600; i < 900; i++) damaged[i] = 0x13;
    expect(["unreadable", null]).toContain(await refusalOf(damaged)); // either refused, or rewritten as a clean picture
  });

  it("refuses an image too small to read a paper on", async () => {
    expect(await refusalOf(await plainPng(120, 90))).toBe("too_small");
  });

  it("refuses a picture so large that decoding it would use the whole memory (decompression bomb)", async () => {
    const bomb = await sharp({ create: { width: 7000, height: 7000, channels: 3, background: "#ffffff" } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    expect(bomb.length).toBeLessThan(DOCUMENT_MAX_BYTES);
    expect(await refusalOf(new Uint8Array(bomb))).toBe("unreadable");
  }, 30_000);
});

describe("files that are not papers (T13)", () => {
  it("refuses a page of script named photo.jpg", async () => {
    expect(await refusalOf(text("<script>fetch('/api/x')</script>"))).toBe("format");
  });

  it("refuses an empty file and a file over 8 MiB without reading it further", async () => {
    expect(await refusalOf(new Uint8Array(0))).toBe("empty");
    expect(await refusalOf(new Uint8Array(DOCUMENT_MAX_BYTES + 1).fill(0xff))).toBe("too_large");
    expect(await refusalOf(new Uint8Array(50 * 1024 * 1024))).toBe("too_large"); // the "50 Mo" of T13
  });

  it("stops at the antivirus hook when one says the file is not clean", async () => {
    const infected: ScanProvider = { name: "test", scan: async () => ({ clean: false }) };
    expect(await refusalOf(await jpegWithExif(), infected)).toBe("infected");
  });
});

describe("PDF: kept only when short, readable and without anything active (T13)", () => {
  it("rebuilds a clean PDF as a new file", async () => {
    const original = await cleanPdf(2);
    const clean = await sanitizeDocument(original, noopScanProvider);
    expect(clean.contentType).toBe("application/pdf");
    expect(clean.extension).toBe("pdf");
    const reopened = await PDFDocument.load(clean.bytes);
    expect(reopened.getPageCount()).toBe(2);
    expect(reopened.getAuthor() ?? "").toBe("");
  });

  it("refuses a PDF that runs a script, also when the name is written in disguise", async () => {
    const hidden = await pdfWithJavascript(); // saved with compressed object streams: a text search finds nothing
    expect(Buffer.from(hidden).includes("JavaScript")).toBe(false);
    expect(await refusalOf(hidden)).toBe("pdf_active");
    const disguised = text(
      "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R /Open#41ction << /S /Java#53cript /JS (x) >> >> endobj\n%%EOF",
    );
    expect(await refusalOf(disguised)).toBe("pdf_active");
  });

  it("refuses an encrypted PDF", async () => {
    expect(await refusalOf(text("%PDF-1.4\ntrailer << /Root 1 0 R /Encrypt 5 0 R >>\n%%EOF"))).toBe("pdf_encrypted");
  });

  it("refuses a PDF with too many pages, and one that is not a PDF at all", async () => {
    expect(await refusalOf(await cleanPdf(6))).toBe("pdf_pages");
    expect(await refusalOf(text("%PDF-1.4 this is not a document"))).toBe("pdf_invalid");
  });

  it("refuses a PDF whose page is absurdly large: it costs nothing to send and a lot to open (X1-06)", async () => {
    const page = async (width: number, height: number) => {
      const pdf = await PDFDocument.create();
      pdf.addPage([width, height]);
      return pdf.save();
    };
    const started = performance.now();
    expect(await refusalOf(await page(100, 100_000))).toBe("pdf_page_size");
    expect(await refusalOf(await page(1_000_000, 100))).toBe("pdf_page_size");
    expect(await refusalOf(await page(14_401, 600))).toBe("pdf_page_size");
    expect(performance.now() - started, "refused at once, nothing is drawn").toBeLessThan(2000);
    expect(await refusalOf(await page(0.5, 600))).toBe("pdf_invalid");
  });

  it("keeps the largest page the PDF specification allows (200 inches), and a normal A4", async () => {
    for (const [width, height] of [
      [14_400, 14_400],
      [595, 842],
    ] as const) {
      const pdf = await PDFDocument.create();
      pdf.addPage([width, height]);
      expect(await refusalOf(await pdf.save())).toBeNull();
    }
  });

  it("leaves the links and buttons of the original behind", async () => {
    const original = await pdfWithLink();
    expect(Buffer.from(original).includes("exemple.invalid")).toBe(true);
    const clean = await sanitizeDocument(original, noopScanProvider);
    const raw = Buffer.from(clean.bytes).toString("latin1");
    expect(raw.includes("exemple.invalid")).toBe(false);
    expect(raw.includes("/Annots")).toBe(false);
  });
});
