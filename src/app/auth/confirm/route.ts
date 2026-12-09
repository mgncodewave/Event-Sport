import { NextResponse, type NextRequest } from "next/server";
import { log } from "@/lib/log";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/server/auth/staff-paths";

const LINK_TYPES = ["email", "magiclink", "signup"] as const;
type LinkType = (typeof LINK_TYPES)[number];
const isLinkType = (value: string | null): value is LinkType => LINK_TYPES.includes(value as LinkType);

/**
 * Sign-in link of an e-mail. The screen asks for a 6-digit code, but when the "Send email" hook is not active (demo,
 * new project) Supabase sends its own message with a LINK instead. That link used to land on the home page and sign
 * nobody in. It now ends here: the session is opened from the link (PKCE code or token hash) and the person goes on.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const supabase = await createSupabaseServerClient();

  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash && isLinkType(type)) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;

  if (!ok) {
    // Expired, already used, or opened on another phone than the one that asked (the PKCE proof stays there).
    log.warn("email_link_refused", {});
    return NextResponse.redirect(new URL("/connexion?raison=lien", request.url));
  }
  const { data } = await supabase.from("profiles").select("first_name, birth_date").maybeSingle();
  const complete = Boolean(data?.first_name && data.birth_date);
  const suite = safeNextPath(params.get("suite"), "");
  const firstStop = suite ? `/profil?etape=identite&suite=${encodeURIComponent(suite)}` : "/profil?etape=identite";
  const next = complete ? suite || "/profil" : firstStop;
  return NextResponse.redirect(new URL(next, request.url));
}
