import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/app/site-header";
import { Card, TricolorRule } from "@/components/ui/layout";
import { LoginForm } from "@/features/auth/login-form";
import { getAuthContext } from "@/server/auth/guards";
import { safeNextPath } from "@/server/auth/staff-paths";
import { messages } from "@/messages/fr";

export const metadata: Metadata = { title: messages.auth.loginTitle, robots: { index: false } };
export const instant = false;

/** S04 Connexion par téléphone. */
export default async function LoginPage({ searchParams }: PageProps<"/connexion">) {
  const params = await searchParams;
  const next = typeof params.suite === "string" ? safeNextPath(params.suite, "/profil") : null;
  if (await getAuthContext()) redirect(next ?? "/profil");
  const ended = params.raison === "session";

  return (
    <>
      <SiteHeader />
      <main id="contenu" className="mx-auto w-full max-w-md px-4 py-8">
        <h1 className="h-section">{messages.auth.loginTitle}</h1>
        <TricolorRule />
        <p className="mb-6 text-muted">{messages.auth.loginLead}</p>
        {ended && (
          <p role="status" className="mb-4 rounded-[14px] bg-warning-bg px-4 py-3 text-warning">
            {messages.auth.sessionEnded}
          </p>
        )}
        <Card>
          <LoginForm next={next} />
        </Card>
      </main>
    </>
  );
}
