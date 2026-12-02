import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/app/site-header";
import Link from "next/link";
import { Card, TricolorRule } from "@/components/ui/layout";
import { SignOutButtons } from "@/features/auth/profile-forms";
import { AppError } from "@/lib/errors";
import { requireRole } from "@/server/auth/guards";
import { messages } from "@/messages/fr";

export const metadata: Metadata = { title: messages.staff.homeTitle, robots: { index: false } };
export const instant = false;

const t = messages.staff;
const STAFF_ROLES = ["event_manager", "document_verifier", "finance", "communication", "platform_admin"] as const;

/** Staff console home (placeholder until P03/P11). Guarded by the proxy AND here (doc 09 §6.4). */
export default async function StaffHomePage() {
  const context = await requireRole(STAFF_ROLES).catch((error: unknown) => {
    if (error instanceof AppError)
      redirect(`/staff/connexion?raison=${error.code === "INTERDIT" ? "acces" : "second_facteur"}`);
    throw error;
  });

  return (
    <>
      <SiteHeader />
      <main id="contenu" className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <div>
          <h1 className="h-section">{t.homeTitle}</h1>
          <TricolorRule />
          <p className="text-muted">{t.homeLead}</p>
        </div>
        <Card>
          <h2 className="h-sub mb-1">
            <Link href="/staff/evenements" className="text-royal underline">
              {messages.events.homeCard}
            </Link>
          </h2>
          <p className="text-muted">{messages.events.homeCardHint}</p>
        </Card>
        <Card>
          <h2 className="h-sub mb-3">{t.rolesTitle}</h2>
          <ul className="flex flex-col gap-1">
            {context.roles.map((grant) => (
              <li key={`${grant.role}-${grant.organizationId}-${grant.eventId ?? "all"}`}>{t.roles[grant.role]}</li>
            ))}
          </ul>
        </Card>
        <SignOutButtons />
      </main>
    </>
  );
}
