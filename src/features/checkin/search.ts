import type { ManifestTicket } from "./types";

/** Lower case, no accents, single spaces: "Éloïse  N'Dong" and "eloise n'dong" are the same search. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Search of S22 on the local list: every word of the query must appear in the name, or the query is a phone tail or a reference. */
export function searchTickets(
  tickets: readonly ManifestTicket[],
  query: string,
  limit = 30,
): { rows: ManifestTicket[]; total: number } {
  const q = normalize(query);
  if (q.length < 2) return { rows: [], total: 0 };
  const words = q.split(" ");
  const digits = q.replace(/\D/g, "");
  const matches = tickets.filter((t) => {
    if (digits.length >= 3 && digits === q.replace(/\s/g, "") && t.phone_last4.endsWith(digits.slice(-4))) return true;
    if (normalize(t.ref).includes(q)) return true;
    const name = normalize(t.name);
    return words.every((w) => name.includes(w));
  });
  return { rows: matches.slice(0, limit), total: matches.length };
}
