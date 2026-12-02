import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, cspHeaderName, generateNonce, staticSecurityHeaders, type CspMode } from "@/lib/security-headers";

/**
 * Next.js 16 "proxy" (formerly middleware). Sets security headers on every response.
 * The nonce is passed to rendering through the request CSP header so Next.js applies it to its scripts.
 * Route guards (requireRole, requireAal2) arrive in P02 and also run server-side in each route.
 */
export function proxy(request: NextRequest) {
  const dev = process.env.NODE_ENV === "development";
  const mode: CspMode = process.env.CSP_MODE === "enforce" ? "enforce" : "report-only";
  const nonce = generateNonce();
  const csp = buildCsp(nonce, { dev, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Next.js reads the nonce from this request header, in both modes.
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(cspHeaderName(mode), csp);
  for (const [name, value] of Object.entries(staticSecurityHeaders({ dev }))) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|fonts/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
