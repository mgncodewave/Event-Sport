import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../csv";

describe("csvCell", () => {
  it("leaves plain text and numbers as they are", () => {
    expect(csvCell("Airtel Money")).toBe("Airtel Money");
    expect(csvCell(5000)).toBe("5000");
    expect(csvCell(null)).toBe("");
    expect(csvCell(false)).toBe("false");
  });
  it("quotes what contains the separator, a quote or a line break, doubling the quotes", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(csvCell("ligne\nsuivante")).toBe('"ligne\nsuivante"');
  });
  it("defuses what a spreadsheet would run as a formula", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-2+3")).toBe("'-2+3");
  });
  it("never alters a negative number given as a number (a gap is a value, not text)", () => {
    expect(csvCell(-1000)).toBe("-1000");
  });
});

describe("toCsv", () => {
  it("starts with a byte-order mark and uses semicolons and CRLF", () => {
    const text = toCsv(["a", "b"], [["x", 1]]);
    expect(text.startsWith("﻿")).toBe(true);
    expect(text).toBe("﻿a;b\r\nx;1\r\n");
  });
});
