/**
 * Security headers (doc 09 §7.2, annex A). Pure functions so they can be unit-tested;
 * applied by `src/proxy.ts` to every page and API response.
 *
 * CSP rollout: "report-only" first (P01), enforced at the end of P04 once no legitimate
 * resource is blocked. Switch with CSP_MODE (default report-only).
 */
export type CspMode = "report-only" | "enforce";

export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp(nonce: string, options: { dev: boolean; supabaseUrl?: string }): string {
  const supabase = options.supabaseUrl ? new URL(options.supabaseUrl) : null;
  const supabaseHttp = supabase ? supabase.origin : "";
  const supabaseWs = supabase ? `${supabase.protocol === "https:" ? "wss:" : "ws:"}//${supabase.host}` : "";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${options.dev ? " 'unsafe-eval'" : ""}`,
    // Next.js and Radix inject inline styles; tightened later if feasible (doc 09 annex A).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabaseHttp ? ` ${supabaseHttp}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${supabaseHttp ? ` ${supabaseHttp} ${supabaseWs}` : ""}`,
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
