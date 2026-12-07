/**
 * Security headers (doc 09 §7.2, annex A). Pure functions so they can be unit-tested;
 * applied by `src/proxy.ts` to every page and API response.
 *
 * CSP rollout: "report-only" first (P01), enforced since P04 (D-059) now that every page is rendered per request and
 * carries the nonce. `CSP_MODE=report-only` stays available as an emergency switch.
 */
export type CspMode = "report-only" | "enforce";

/**
 * Enforced everywhere except in `next dev`, where the policy only reports (hot reload and error overlays inject
 * code the policy could block). The production build, the e2e run and every deployment enforce.
 */
export function resolveCspMode(value: string | undefined, nodeEnv: string | undefined): CspMode {
  if (value === "enforce" || value === "report-only") return value;
  return nodeEnv === "development" ? "report-only" : "enforce";
}

export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/** Google Analytics 4 hosts, allowed only when a measurement ID is configured (the script still waits for consent). */
const ANALYTICS_HOSTS =
  "https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com";

export function buildCsp(nonce: string, options: { dev: boolean; supabaseUrl?: string; analytics?: boolean }): string {
  const supabase = options.supabaseUrl ? new URL(options.supabaseUrl) : null;
  const supabaseHttp = supabase ? supabase.origin : "";
  const supabaseWs = supabase ? `${supabase.protocol === "https:" ? "wss:" : "ws:"}//${supabase.host}` : "";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${options.dev ? " 'unsafe-eval'" : ""}`,
    // Next.js and Radix inject inline styles; tightened later if feasible (doc 09 annex A).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabaseHttp ? ` ${supabaseHttp}` : ""}${options.analytics ? ` ${ANALYTICS_HOSTS}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${supabaseHttp ? ` ${supabaseHttp} ${supabaseWs}` : ""}${options.analytics ? ` ${ANALYTICS_HOSTS}` : ""}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];
  if (!options.dev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function staticSecurityHeaders(options: { dev: boolean }): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Frame-Options": "DENY",
  };
  // HSTS only over HTTPS deployments; "preload" after validation of the domain (doc 09 §7.2).
  if (!options.dev) headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains";
  return headers;
}

export function cspHeaderName(mode: CspMode): string {
  return mode === "enforce" ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}
