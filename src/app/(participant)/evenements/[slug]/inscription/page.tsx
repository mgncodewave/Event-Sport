import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/layout";
import { eventPath } from "@/features/catalog/share";
import { StartForm } from "@/features/registrations/start-form";
import { getAuthContext } from "@/server/auth/guards";
import { loadRegistrableEvent, loadStartData } from "@/server/registrations/queries";
import { sec_registration } from "@/messages/sections/registration";

const messages = { registration: sec_registration } as const;

const t = messages.registration.start;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** S06 Inscription, étape 1 : qui participe, dans quelle catégorie (adulte, ou parent pour un enfant). */
export default async function StartRegistrationPage({ params }: PageProps<"/evenements/[slug]/inscription">) {
  const { slug } = await params;
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`${eventPath(slug)}/inscription`)}`);
  const event = await loadRegistrableEvent(context.supabase, slug);
  if (!event) notFound();
  const data = event.open ? await loadStartData(context.supabase, context.userId, event.id) : null;

  return (
    <PageShell
      title={t.title}
      lead={t.lead(event.name)}
      back={{ href: eventPath(slug), label: t.backToEvent }}
      width="narrow"
    >
      {!data ? (
        <EmptyState title={t.eventClosed} />
      ) : !data.profileComplete ? (
        <Card className="flex flex-col items-start gap-4">
          <p>{t.profileIncomplete}</p>
          <Button asChild>
            <Link href="/profil">{t.profileLink}</Link>
          </Button>
        </Card>
      ) : (
        <div className="flex flex-col gap-(--space-stack)">
          <StartForm eventId={event.id} options={data.options} />
          <p className="text-sm text-muted">
            {t.addChildLead}{" "}
            <Link
              href="/profil#enfants"
              className="inline-flex min-h-11 items-center font-medium text-forest underline"
            >
              {t.addChild}
            </Link>
          </p>
        </div>
      )}
    </PageShell>
  );
}
