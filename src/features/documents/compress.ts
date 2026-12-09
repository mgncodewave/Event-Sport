import { COMPRESS_MAX_SIDE, TARGET_UPLOAD_BYTES } from "./constants";

/** Size of a picture that fits in a square of `maxSide`, never enlarged. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/**
 * Shrinks a phone photo before it is sent (3 to 6 MB become about 300 KB: a minute less on a weak mobile network).
 * The picture is drawn upright on a white canvas and written again as JPEG, so the browser itself drops the camera
 * tags (GPS, device) before anything leaves the phone; the server rewrites the file anyway. A PDF, an image the
 * browser cannot read (some HEIC) or a file that would not get smaller goes as it is: the server decides.
 */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = fitWithin(bitmap.width, bitmap.height, COMPRESS_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    let quality = 0.85;
    let blob = await toBlob(canvas, quality);
    while (blob && blob.size > TARGET_UPLOAD_BYTES && quality > 0.5) {
      quality -= 0.1;
      blob = await toBlob(canvas, quality);
    }
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
