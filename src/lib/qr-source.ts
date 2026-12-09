/**
 * Source of the `<img>` that shows the TOTP QR code.
 * supabase-js already returns a complete `data:image/svg+xml;utf-8,<svg…>` URI. Wrapping it a second time produced an
 * image the browser could not decode (the person only saw the alternative text). A raw SVG is wrapped once.
 */
export function qrCodeSource(qrCode: string): string {
  return qrCode.startsWith("data:") ? qrCode : `data:image/svg+xml;utf-8,${encodeURIComponent(qrCode)}`;
}
