import sharp from "sharp";
import { IMAGE_MAX_PIXELS, IMAGE_MAX_SIDE, IMAGE_MIN_SIDE } from "@/features/documents/constants";
import { DocumentRefusal } from "./refusal";

/**
 * Re-encodes a photo of a paper: decoded fully (a truncated or hybrid file fails here), turned upright from its
 * orientation tag, bounded in size, flattened on white, and written again as a plain JPEG. Nothing of the original
 * container survives: no GPS position, no device, no thumbnail, no comment, no trailing bytes (T13, SEC-10).
 */
export async function sanitizeImage(bytes: Uint8Array): Promise<{ bytes: Uint8Array; contentType: "image/jpeg" }> {
  try {
    const source = sharp(bytes, { limitInputPixels: IMAGE_MAX_PIXELS, failOn: "error", animated: false });
    const meta = await source.metadata();
    if ((meta.pages ?? 1) > 1) throw new DocumentRefusal("animated");
    if (!meta.width || !meta.height) throw new DocumentRefusal("unreadable");
    const { data, info } = await source
      .rotate() // applies the orientation tag, then the tag is dropped with every other metadata (none is kept)
      .resize({ width: IMAGE_MAX_SIDE, height: IMAGE_MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    if (Math.min(info.width, info.height) < IMAGE_MIN_SIDE) throw new DocumentRefusal("too_small");
    return { bytes: new Uint8Array(data), contentType: "image/jpeg" };
  } catch (error) {
    if (error instanceof DocumentRefusal) throw error;
    throw new DocumentRefusal("unreadable");
  }
}
