/** Staff console paths: TOTP and the stricter session rules apply (doc 09 §6.2, §6.3). */
export const STAFF_LOGIN_PATH = "/staff/connexion";

/**
 * `/api/documents/*` is deliberately NOT here: a refusal there must reach the route, which logs it (T14). Their
 * inactivity limit for the staff is enforced in `getAuthContext()` instead (X1-05).
 */
export function isStaffPath(pathname: string): boolean {
  return (
    (pathname === "/staff" || pathname.startsWith("/staff/") || pathname.startsWith("/api/staff/")) &&
    !pathname.startsWith(STAFF_LOGIN_PATH)
  );
}

/** Cash desk pages: the only staff pages a door agent (SMS sign-in, no second factor, D-043) may open. */
export const DESK_HOME_PATH = "/staff/guichet";
export function isDeskPath(pathname: string): boolean {
  return pathname === DESK_HOME_PATH || /^\/staff\/evenements\/[^/]+\/guichet(\/|$)/.test(pathname);
}

/** Only same-site relative paths are accepted as "continue to" targets (no open redirect). */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
