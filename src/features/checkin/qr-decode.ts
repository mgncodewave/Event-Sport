import jsQR from "jsqr";

/** Reads one QR code from RGBA pixels. Pure and synchronous: it runs in a worker so the camera preview never stutters. */
export function decodeFrame(data: Uint8ClampedArray, width: number, height: number): string | null {
  const found = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
  return found?.data ? found.data : null;
}
