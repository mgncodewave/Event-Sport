import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/app/auth-shell";
import { LoginForm } from "@/features/auth/login-form";
import { PurgeTicketsOnMount } from "@/features/tickets/purge-on-mount";
import { getAuthContext } from "@/server/auth/guards";
import { phoneLoginEnabled } from "@/server/auth/phone-login";
import { safeNextPath } from "@/server/auth/staff-paths";
import { sec_auth } from "@/messages/sections/auth";

const messages = { auth: sec_auth } as const;

export const metadata: Metadata = { title: messages.auth.loginTitle, robots: { index: false } };
export const instant = false;

/** S04 Connexion ou inscription, par téléphone ou par e-mail. `?mode=inscription` ouvre directement l'inscription. */
export default async function LoginPage({ searchParams }: PageProps<"/connexion">) {
  const params = await searchParams;
  const next = typeof params.suite === "string" ? safeNextPath(params.suite, "/profil") : null;
  if (await getAuthContext()) redirect(next ?? "/profil");
  const ended = params.raison === "session";
  const badLink = params.raison === "lien";
  const initialMode = params.mode === "inscription" ? "signup" : "login";

  return (
    <AuthShell
      title={messages.auth.loginTitle}
      lead={messages.auth.loginLead}
      otherSpace="staff"
      notice={
        (ended || badLink) && (
          <p role="status" className="rounded-field bg-warning-bg px-4 py-3 text-warning">
            {badLink ? messages.auth.linkInvalid : messages.auth.sessionEnded}
          </p>
        )
      }
    >
      <PurgeTicketsOnMount />
      <LoginForm next={next} initialMode={initialMode} phoneLogin={phoneLoginEnabled()} />
    </AuthShell>
  );
}
