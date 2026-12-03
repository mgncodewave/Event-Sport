/** Staff console paths: TOTP and the stricter session rules apply (doc 09 §6.2, §6.3). */
export const STAFF_LOGIN_PATH = "/staff/connexion";

/** The one document route a verifier uses: it serves the papers of minors, so it is held to the staff rules (X1-05). */
const DOCUMENT_VIEW_PATH = /^\/api\/documents\/[^/]+\/view\/?$/;

export function isStaffPath(pathname: string): boolean {
  return (
    (pathname === "/staff" ||
      pathname.startsWith("/staff/") ||
      pathname.startsWith("/api/staff/") ||
      DOCUMENT_VIEW_PATH.test(pathname)) &&
    !pathname.startsWith(STAFF_LOGIN_PATH)
  );
}

/** Only same-site relative paths are accepted as "continue to" targets (no open redirect). */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
