import { describe, expect, it } from "vitest";
import { qrCodeSource } from "./qr-source";

describe("qrCodeSource", () => {
  it("keeps the data URI returned by supabase-js as it is (no second wrapping)", () => {
    const uri = 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg"></svg>';
    expect(qrCodeSource(uri)).toBe(uri);
  });

  it("wraps a raw SVG once and encodes it", () => {
    const source = qrCodeSource('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
    expect(source.startsWith("data:image/svg+xml;utf-8,%3Csvg")).toBe(true);
    expect(source.match(/data:/g)).toHaveLength(1);
  });
});
