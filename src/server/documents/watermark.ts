import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import sharp from "sharp";

/*
 * Named watermark (doc 09 §7.3): the reviewer's name and the time are burned INTO the pixels (or the page) that leave
 * the server, so that a photo of the screen or a saved copy always says who opened it and when. It is a deterrent next
 * to the access log and the hourly quota, not a lock: whatever a browser shows, a person can photograph.
 * The letters are drawn from a small built-in bitmap font: no font file, no system font, the same result everywhere.
 */

const GLYPHS: Record<string, readonly number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  ":": [0, 0x04, 0, 0, 0, 0x04, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
};

const CELL = 6; // 5 columns of a letter and one of space
const ROWS = 7;

/** "Élodie N'Dong" -> "ELODIE N'DONG": accents removed, capitals, anything the font lacks becomes "?". */
export function watermarkText(reviewerName: string, at: Date): string {
  const name = reviewerName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 36)
    .split("")
    .map((char) => (char in GLYPHS ? char : "?"))
    .join("");
  // Libreville wall clock, as the verifiers and the log read it.
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Libreville",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${name || "VERIFICATEUR"} - ${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

/** SVG path data of the text at a pixel size of `unit`, starting at 0,0. */
export function textPath(text: string, unit: number): { d: string; width: number; height: number } {
  let d = "";
  [...text].forEach((char, index) => {
    const rows = GLYPHS[char] ?? GLYPHS["?"]!;
    rows.forEach((bits, row) => {
      for (let column = 0; column < 5; column++) {
        if (bits & (1 << (4 - column)))
          d += `M${(index * CELL + column) * unit} ${row * unit}h${unit}v${unit}h-${unit}z`;
      }
    });
  });
  return { d, width: text.length * CELL * unit, height: ROWS * unit };
}

/** Tiles of the text, turned by 30 degrees, over the whole picture: cropping one corner does not remove it. */
export function watermarkSvg(width: number, height: number, text: string): string {
  const unit = Math.max(2, Math.round(Math.min(width, height) / 300));
  const glyphs = textPath(text, unit);
  // Sparse enough to read a name and a date through it, dense enough that no corner of the paper is clear.
  const stepX = glyphs.width + 24 * unit;
  const stepY = glyphs.height + 44 * unit;
  const reach = Math.ceil(Math.hypot(width, height));
  const uses: string[] = [];
  let row = 0;
  for (let y = -reach; y <= reach * 2; y += stepY, row++) {
    for (let x = -reach + (row % 2 ? stepX / 2 : 0); x <= reach * 2; x += stepX) {
      uses.push(`<use xlink:href="#t" x="${Math.round(x)}" y="${y}"/>`);
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">` +
    `<defs><g id="t"><path d="${glyphs.d}" fill="#000" fill-opacity="0.3" transform="translate(${unit} ${unit})"/>` +
    `<path d="${glyphs.d}" fill="#fff" fill-opacity="0.45"/></g></defs>` +
    `<g transform="rotate(-30 ${width / 2} ${height / 2})">${uses.join("")}</g></svg>`
  );
}

export async function watermarkImage(image: Uint8Array, text: string): Promise<Uint8Array> {
  const { width, height } = await sharp(image).metadata();
  if (!width || !height) throw new Error("watermark_unreadable_image");
  const marked = await sharp(image)
    .composite([{ input: Buffer.from(watermarkSvg(width, height, text)), top: 0, left: 0 }])
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Uint8Array(marked);
}

/** Most copies of the text drawn on one page: a normal page takes about 200, a freak one is spaced out (X1-06). */
export const MAX_STAMPS_PER_PAGE = 2000;

export async function watermarkPdf(pdf: Uint8Array, text: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error("watermark_unreadable_page");
    }
    const size = Math.max(10, Math.min(width, height) / 38);
    const baseX = font.widthOfTextAtSize(text, size) + size * 3;
    const baseY = size * 5;
    // The loops below cover 3 widths by 3 heights; the bigger the page, the wider the spacing, never the work.
    const crowding = Math.max(
      1,
      Math.sqrt((((3 * width) / baseX + 1) * ((3 * height) / baseY + 1)) / MAX_STAMPS_PER_PAGE),
    );
    const stepX = baseX * crowding;
    const stepY = baseY * crowding;
    let row = 0;
    for (let y = -height; y <= height * 2; y += stepY, row++) {
      for (let x = -width + (row % 2 ? stepX / 2 : 0); x <= width * 2; x += stepX) {
        page.drawText(text, { x, y, size, font, color: rgb(0.35, 0.35, 0.35), opacity: 0.32, rotate: degrees(30) });
      }
    }
  }
  return doc.save({ useObjectStreams: false });
}
