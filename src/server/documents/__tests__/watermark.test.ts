import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanPdf, jpegWithExif } from "./fixtures";
import { MAX_STAMPS_PER_PAGE, textPath, watermarkImage, watermarkPdf, watermarkSvg, watermarkText } from "../watermark";

/** Number of copies of the text drawn in a PDF: the page content is deflated, so each stream is opened and its `Tj` counted. */
function countStamps(pdf: Uint8Array): number {
  const raw = Buffer.from(pdf).toString("latin1");
  let total = 0;
  for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      total += (inflateSync(Buffer.from(match[1]!, "latin1")).toString("latin1").match(/Tj/g) ?? []).length;
    } catch {
      /* not a deflated content stream (font, metadata) */
    }
  }
  return total;
}

const AT = new Date("2026-12-03T08:41:00Z"); // 09:41 in Libreville (UTC+1)

describe("text of the watermark", () => {
  it("says who and when, on the Libreville clock", () => {
    expect(watermarkText("Vérificateur Exemple", AT)).toBe("VERIFICATEUR EXEMPLE - 2026-12-03 09:41");
  });

  it("drops accents, keeps apostrophes, replaces what the font does not have", () => {
    expect(watermarkText("Élodie N’Dong", AT)).toBe("ELODIE N'DONG - 2026-12-03 09:41");
    expect(watermarkText("Zoë Ø", AT)).toBe("ZOE ? - 2026-12-03 09:41");
  });

  it("never prints an empty name, and cuts a very long one", () => {
    expect(watermarkText("   ", AT)).toMatch(/^VERIFICATEUR - /);
    expect(watermarkText("A".repeat(80), AT).split(" - ")[0]).toHaveLength(36);
  });

  it("does not depend on the time zone of the machine", () => {
    expect(watermarkText("Test", new Date("2026-12-03T23:30:00Z"))).toBe("TEST - 2026-12-04 00:30");
  });
});

describe("drawing", () => {
  it("draws every letter of the text from the built-in font", () => {
    const { d, width, height } = textPath("AB 12", 2);
    expect(d.length).toBeGreaterThan(50);
    expect(width).toBe(5 * 6 * 2);
    expect(height).toBe(14);
  });

  it("tiles the whole picture, not one corner", () => {
    const svg = watermarkSvg(1200, 900, "TEST - 2026-12-03 09:41");
    expect((svg.match(/<use /g) ?? []).length).toBeGreaterThan(20);
  });
});

describe("the document leaves the server marked", () => {
  it("burns the text into the pixels of a photo, same size, still a JPEG", async () => {
    const stored = await sharp(await jpegWithExif(800, 600))
      .removeAlpha()
      .jpeg()
      .toBuffer();
    const marked = await watermarkImage(stored, watermarkText("Vérificateur Exemple", AT));
    const [before, after] = await Promise.all(
      [stored, Buffer.from(marked)].map((bytes) => sharp(bytes).raw().toBuffer({ resolveWithObject: true })),
    );
    expect([after.info.width, after.info.height]).toEqual([before.info.width, before.info.height]);
    let changed = 0;
    for (let i = 0; i < before.data.length; i += 3) {
      if (Math.abs(before.data[i]! - after.data[i]!) > 12) changed++;
    }
    expect(changed / (before.data.length / 3), "a visible share of the picture is marked").toBeGreaterThan(0.01);
    expect((await sharp(marked).metadata()).format).toBe("jpeg");
  });

  it("writes the text on every page of a PDF", async () => {
    const original = await cleanPdf(2);
    const marked = await watermarkPdf(original, "TEST - 2026-12-03 09:41");
    expect((await PDFDocument.load(marked)).getPageCount()).toBe(2);
    expect(marked.length).toBeGreaterThan(original.length + 500);
  });

  it("keeps a normal page fully tiled (no thinning for an A4)", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([595, 842]);
    const stamps = countStamps(await watermarkPdf(await pdf.save(), watermarkText("Vérificateur Exemple", AT)));
    expect(stamps).toBeGreaterThan(100);
    expect(stamps).toBeLessThan(MAX_STAMPS_PER_PAGE);
  });

  it("does not grow with the size of a page that was stored before the size limit existed (X1-06)", async () => {
    for (const [width, height] of [
      [100, 100_000],
      [1_000_000, 100],
    ] as const) {
      const pdf = await PDFDocument.create();
      pdf.addPage([width, height]);
      const started = performance.now();
      const marked = await watermarkPdf(await pdf.save(), watermarkText("Vérificateur Exemple", AT));
      const stamps = countStamps(marked);
      expect(stamps, `${width} x ${height}`).toBeLessThanOrEqual(MAX_STAMPS_PER_PAGE * 2);
      expect(performance.now() - started, `${width} x ${height}`).toBeLessThan(5000);
    }
  });
});
