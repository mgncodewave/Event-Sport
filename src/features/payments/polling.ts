/**
 * How long to wait before asking the server again about a waiting payment. Quick at first (most payments are validated
 * within seconds), then spaced out so that a slow network or a long wait does not burn data or battery, and slower again
 * while the tab is hidden. Pure, so that it is tested.
 */
export const POLL_FIRST_MS = 3000;
export const POLL_MAX_MS = 15_000;
export const POLL_HIDDEN_MS = 30_000;

export function nextPollDelay(attempt: number, hidden: boolean): number {
  const steps = Math.max(0, Math.floor(attempt));
  const base = Math.min(POLL_MAX_MS, Math.round(POLL_FIRST_MS * 1.4 ** steps));
  return hidden ? Math.max(base, POLL_HIDDEN_MS) : base;
}
