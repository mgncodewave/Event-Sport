/**
 * CSV for Excel as used in France and Gabon: semicolon separator, quoted cells, a byte-order mark so that accents open
 * correctly. A cell that a spreadsheet could read as a formula (starts with = + - @ or a control character) is
 * prefixed with an apostrophe: an export must never run anything on the machine that opens it.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "string" ? value : String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(
  header: readonly string[],
  rows: readonly (readonly (string | number | boolean | null)[])[],
): string {
  const lines = [header, ...rows].map((line) => line.map(csvCell).join(";"));
  return `﻿${lines.join("\r\n")}\r\n`;
}
