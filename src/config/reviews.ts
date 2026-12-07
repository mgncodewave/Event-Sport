/**
 * Real reviews only (rule 10 of CLAUDE.md: nothing invented). Add one only with the author's written agreement, and
 * for a minor the parent's. `null` rating = text only. The home page shows an honest notice while the list is empty.
 */
export interface Review {
  author: string;
  /** e.g. "Parent d'un joueur U13", "Joueur, Weekend Cup 2026". */
  role: string;
  text: string;
  rating: 1 | 2 | 3 | 4 | 5 | null;
  /** ISO date of the review. */
  date: string;
}

export const reviews: Review[] = [];
