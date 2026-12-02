/** Longest stretch, in px, a page can be pulled past its top or bottom edge. */
export const ELASTIC_MAX = 96;

/**
 * Rubber-band curve: the first pixels of pull move the page almost one for one, then resistance grows and the stretch
 * approaches `max` without ever reaching it (the same shape as the iOS overscroll).
 */
export function rubberBand(pull: number, max: number = ELASTIC_MAX): number {
  if (pull <= 0) return 0;
  return max * (1 - 1 / ((pull * 0.5) / max + 1));
}

export type Edge = "top" | "bottom";

/**
 * Which edge a wheel movement pulls on, if any. `dy` follows the wheel convention: negative scrolls up, positive
 * scrolls down. A page at its top is pulled by scrolling up; a page at its bottom by scrolling down.
 */
export function edgeForWheel(dy: number, atTop: boolean, atBottom: boolean): Edge | null {
  if (dy < 0 && atTop) return "top";
  if (dy > 0 && atBottom) return "bottom";
  return null;
}

/**
 * New pull length after one wheel movement while an edge is stretched: scrolling further out adds to the pull,
 * scrolling back in takes it off. Zero means the page is back at rest and normal scrolling resumes.
 */
export function nextPull(pull: number, edge: Edge, dy: number): number {
  const outward = edge === "top" ? dy < 0 : dy > 0;
  const next = pull + (outward ? Math.abs(dy) : -Math.abs(dy));
  return Math.max(next, 0);
}
