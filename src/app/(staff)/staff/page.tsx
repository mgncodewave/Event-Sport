import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { SignOutButtons } from "@/features/auth/profile-forms";
import { AppError } from "@/lib/errors";
import { requireRole } from "@/server/auth/guards";
import { listEvents } from "@/server/events/queries";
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

  const events = await listEvents(context.supabase);
  const stats = [
    { label: t.stats.all, value: events.length },
    { label: t.stats.public, value: events.filter((e) => e.status === "public").length },
    { label: t.stats.draft, value: events.filter((e) => e.status === "draft").length },
  ];

  return (
    <StaffShell title={t.homeTitle} lead={t.homeLead}>
      <ul aria-label={t.statsLabel} className="grid grid-cols-3 gap-3 md:gap-(--space-stack)">
        {stats.map((stat) => (
          <li key={stat.label} className="rounded-card border border-line bg-white p-4 shadow-soft-sm md:p-6">
            <p className="num-display text-5xl text-royal md:text-7xl">{stat.value}</p>
            <p className="mt-2 text-sm font-medium text-muted md:text-base">{stat.label}</p>
          </li>
        ))}
      </ul>
      <div className="grid gap-(--space-stack) lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Stadium className="group relative rounded-card p-6 shadow-soft md:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="h-sub md:text-2xl">
                <Link href="/staff/evenements" className="after:absolute after:inset-0 after:content-['']">
                  {messages.events.homeCard}
                </Link>
              </h2>
              <p className="mt-2 max-w-md text-white/85">{messages.events.homeCardHint}</p>
            </div>
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-full bg-cta text-navy transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
            >
              <ArrowUpRight className="size-6" />
            </span>
          </div>
        </Stadium>
        <Card>
          <h2 className="h-sub mb-3">{t.rolesTitle}</h2>
          <ul className="flex flex-col gap-1">
            {context.roles.map((grant) => (
              <li key={`${grant.role}-${grant.organizationId}-${grant.eventId ?? "all"}`}>{t.roles[grant.role]}</li>
            ))}
          </ul>
        </Card>
      </div>
      <SignOutButtons />
    </StaffShell>
  );
}
