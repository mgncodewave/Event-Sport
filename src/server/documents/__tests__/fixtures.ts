import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import sharp from "sharp";

/** A photo-like image: a gradient, so that a re-encoding is visible and a flat color cannot hide a defect. */
export async function jpegWithExif(width = 900, height = 600, orientation = 1): Promise<Uint8Array> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      pixels[i] = (x * 255) / width;
      pixels[i + 1] = (y * 255) / height;
      pixels[i + 2] = 128;
    }
  }
  const buffer = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .withExif({
      IFD0: { Copyright: "Personne Exemple", Make: "AppareilExemple", Model: "ModeleExemple" },
      IFD3: {
        GPSLatitudeRef: "S",
        GPSLatitude: "0/1 23/1 4000/100",
        GPSLongitudeRef: "E",
        GPSLongitude: "9/1 27/1 3000/100",
      },
    })
    .withMetadata({ orientation })
    .jpeg({ quality: 90 })
    .toBuffer();
  return new Uint8Array(buffer);
}

export async function plainPng(width = 700, height = 500): Promise<Uint8Array> {
  const buffer = await sharp({ create: { width, height, channels: 3, background: "#d9c9a3" } })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

export const text = (value: string) => new TextEncoder().encode(value);

export async function cleanPdf(pages = 1): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage([400, 300]).drawText(`Page ${i + 1}`, { x: 40, y: 150, size: 24 });
  return pdf.save();
}

export async function pdfWithJavascript(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 300]);
  pdf.catalog.set(PDFName.of("OpenAction"), pdf.context.obj({ S: "JavaScript", JS: PDFString.of("app.alert(1)") }));
  return pdf.save();
}

export async function pdfWithLink(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 300]);
  const link = pdf.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [10, 10, 100, 40],
    A: { Type: "Action", S: "URI", URI: PDFString.of("https://exemple.invalid/") },
  });
  page.node.set(PDFName.of("Annots"), pdf.context.obj([pdf.context.register(link)]));
  return pdf.save({ useObjectStreams: false }); // readable as text, so that the test can prove the link is gone
}
