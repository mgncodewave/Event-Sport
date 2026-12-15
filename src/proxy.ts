import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ACTIVITY_COOKIE, readActivity, signActivity } from "@/lib/activity-cookie";
import { isPrefetchRequest } from "@/lib/prefetch";
import { buildCsp, cspHeaderName, generateNonce, resolveCspMode, staticSecurityHeaders } from "@/lib/security-headers";
import { checkSession, effectiveLastActivity, strictestRule } from "@/lib/session-policy";
import type { Database } from "@/lib/supabase/database.types";
import { authenticatedAt, isAal2, type VerifiedClaims } from "@/server/auth/claims";
import { DESK_HOME_PATH, isDeskPath, isStaffPath, STAFF_LOGIN_PATH } from "@/server/auth/staff-paths";

/**
 * Next.js 16 proxy (runs before every page and API route):
 * 1. security headers and CSP nonce (P01);
 * 2. Supabase session refresh (cookies), so server code always sees a valid session;
 * 3. staff console gate: signed in, TOTP (aal2), session lifetime and inactivity per role (doc 09 §6.3).
 * Pages and routes re-check with requireRole/requireAal2; the database re-checks with RLS.
 * No request skips this file: a header such as `next-router-prefetch` is set by the sender, so it cannot be a reason to
 * skip the gate. A prefetch is gated like any request but does not renew the inactivity clock (X1-05).
 */
export async function proxy(request: NextRequest) {
  // An e-mail sign-in link whose address is not on Auth's allow list falls back to the site root with ?code=:
  // send it to the page that opens the session (/auth/confirm) instead of showing the home page signed out.
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const confirm = new URL("/auth/confirm", request.url);
    confirm.search = request.nextUrl.search;
    return NextResponse.redirect(confirm);
  }
  const dev = process.env.NODE_ENV === "development";
  const mode = resolveCspMode(process.env.CSP_MODE, process.env.NODE_ENV);
  const nonce = generateNonce();
  const csp = buildCsp(nonce, {
    dev,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    analytics: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const pendingCookies: { name: string; value: string; options?: Parameters<NextResponse["cookies"]["set"]>[2] }[] = [];
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let decision: NextResponse | null = null;
  let activityCookie: string | null = null;

  if (supabaseUrl && anonKey) {
    const supabase = createServerClient<Database>(supabaseUrl, anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const cookie of cookiesToSet) {
            request.cookies.set(cookie.name, cookie.value);
            pendingCookies.push(cookie);
          }
        },
      },
    });
    const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
    const { data } = hasAuthCookie ? await supabase.auth.getClaims() : { data: null };
    const claims = (data?.claims ?? null) as VerifiedClaims | null;

    if (isStaffPath(request.nextUrl.pathname)) {
      // A server action that answers with a cookie makes Next re-render the page at once, which closes the modal that
      // holds the answer; the refresh the modal does on closing renews the clock instead.
      const renew = !isPrefetchRequest(request.headers) && !request.headers.has("next-action");
      const gate = await staffGate(request, supabase, claims, renew);
      if ("deny" in gate) decision = gate.deny;
      else activityCookie = gate.activity;
    }
  }

  const response = decision ?? NextResponse.next({ request: { headers: requestHeaders } });
  for (const { name, value, options } of pendingCookies) response.cookies.set(name, value, options);
  if (activityCookie) {
    response.cookies.set(ACTIVITY_COOKIE, activityCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
    });
  }
  if (pendingCookies.length || activityCookie) response.headers.set("Cache-Control", "private, no-store");
  response.headers.set(cspHeaderName(mode), csp);
  for (const [name, value] of Object.entries(staticSecurityHeaders({ dev }))) response.headers.set(name, value);
  return response;
}

type ProxyClient = ReturnType<typeof createServerClient<Database>>;

type GateResult = { deny: NextResponse } | { activity: string | null };

async function staffGate(
  request: NextRequest,
  supabase: ProxyClient,
  claims: VerifiedClaims | null,
  renewActivity: boolean,
): Promise<GateResult> {
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const deny = (reason: string, status: 401 | 403 = 401): { deny: NextResponse } => {
    if (isApi) {
      return {
        deny: NextResponse.json(
          { code: status === 401 ? "NON_AUTHENTIFIE" : "INTERDIT", message: reason, action: "se_connecter" },
          { status, headers: { "Cache-Control": "no-store" } },
        ),
      };
    }
    const url = new URL(STAFF_LOGIN_PATH, request.url);
    url.searchParams.set("raison", reason);
    url.searchParams.set("suite", request.nextUrl.pathname);
    return { deny: NextResponse.redirect(url) };
  };

  if (!claims) return deny("connexion");

  const at = authenticatedAt(claims);
  const { data: grants } = await supabase.rpc("my_roles");
  const roles = (grants ?? []).map((g) => g.role);
  // Door agents sign in by SMS code without a second factor (D-043): the cash desk is the only staff area they open.
  // At aal1 a staff member also sees only their door_agent grants, so has_staff_grant tells the two apart.
  const deskAgentOnly = roles.length > 0 && roles.every((role) => role === "door_agent");
  if (deskAgentOnly && !isAal2(claims)) {
    const { data: isStaff } = await supabase.rpc("has_staff_grant");
    if (isStaff) return deny("second_facteur");
    if (!isDeskPath(request.nextUrl.pathname)) {
      if (isApi) return deny("acces", 403);
      return { deny: NextResponse.redirect(new URL(DESK_HOME_PATH, request.url)) };
    }
  } else {
    if (!isAal2(claims)) return deny("second_facteur");
    if (deskAgentOnly && !isDeskPath(request.nextUrl.pathname)) return deny("acces", 403);
    // E3: staff without a verified address get no role from the database; send them to the verification screen.
    if (roles.length === 0) {
      const { data: status } = await supabase.rpc("my_email_status");
      const s = status?.[0];
      if (s?.staff && !s.verified && !s.grace_until) {
        if (isApi) return deny("email", 403);
        return { deny: NextResponse.redirect(new URL("/staff/connexion/verifier-email", request.url)) };
      }
    }
  }

  const secret = process.env.SESSION_ACTIVITY_SECRET;
  if (!secret || at === null) return deny("expiree");
  const now = Math.floor(Date.now() / 1000);
  const lastActivity = await readActivity(secret, request.cookies.get(ACTIVITY_COOKIE)?.value);
  const rule = strictestRule(roles);
  const verdict = checkSession(rule, at, effectiveLastActivity(rule, lastActivity, at), now);
  if (!verdict.ok) {
    await supabase.auth.signOut({ scope: "local" });
    const result = deny(verdict.reason === "idle" ? "inactivite" : "expiree");
    result.deny.cookies.delete(ACTIVITY_COOKIE);
    return result;
  }
  return { activity: renewActivity ? await signActivity(secret, now) : null };
}

export const config = {
  matcher: [
    // Everything but static assets. No `missing` header condition: the sender picks headers (X1-05).
    "/((?!_next/static|_next/image|favicon.ico|fonts/|brand/).*)",
  ],
};
