import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { AddChildForm, ProfileForm, SignOutButtons } from "@/features/auth/profile-forms";
import { formatCalendarDate, toCalendarDate } from "@/lib/dates";
import { formatGabon, isE164 } from "@/lib/phone";
import { getAuthContext } from "@/server/auth/guards";
import { phoneLoginEnabled } from "@/server/auth/phone-login";
import { safeNextPath } from "@/server/auth/staff-paths";
import { sec_profile } from "@/messages/sections/profile";

const messages = { profile: sec_profile } as const;

export const metadata: Metadata = { title: messages.profile.title, robots: { index: false } };
export const instant = false;

const t = messages.profile;

/** S05 Profil du participant: own identity, emergency contact, children (doc 01 M01-03, M01-04). */
export default async function ProfilePage({ searchParams }: PageProps<"/profil">) {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/profil");
  const { supabase, userId } = context;
  const params = await searchParams;
  const welcome = params.etape === "identite";
  const suite = safeNextPath(typeof params.suite === "string" ? params.suite : null, "/evenements");

  const [{ data: profile }, { data: children }, { data: links }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase
      .from("participants")
      .select("id, first_name, last_name, birth_date")
      .is("profile_id", null)
      .order("created_at"),
    supabase.from("guardian_links").select("participant_id, status").eq("guardian_id", userId),
  ]);
  const doorAgent = context.roles.some((grant) => grant.role === "door_agent");
  const linkStatus = new Map((links ?? []).map((link) => [link.participant_id, link.status]));
  if (!profile) redirect("/connexion?raison=session");

  return (
    <PageShell title={t.title} width="page">
      {welcome && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-3 rounded-field bg-forest-bg px-4 py-3 text-forest"
        >
          {profile.first_name && profile.birth_date ? (
            <>
              {t.ready}
              <Link href={suite} className="inline-flex min-h-11 items-center font-bold underline">
                {suite === "/evenements" ? t.readyEvents : t.readyLink}
              </Link>
            </>
          ) : (
            t.welcome
          )}
        </p>
      )}
      <div className="grid grid-cols-1 gap-(--space-stack) lg:grid-cols-2 lg:items-start lg:gap-10">
        <section aria-labelledby="identite">
          <h2 id="identite" className="h-sub mb-4">
            {t.identity}
          </h2>
          <Card>
            {phoneLoginEnabled() && (
              <p className="mb-5 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                <span>
                  {t.phone} :{" "}
                  <strong className="text-ink">
                    {profile.phone && isE164(profile.phone) ? formatGabon(profile.phone) : "—"}
                  </strong>
                </span>
                <Link
                  href="/profil/telephone"
                  className="inline-flex min-h-11 items-center font-medium text-forest underline"
                >
                  {t.changePhone}
                </Link>
              </p>
            )}
            <ProfileForm values={profile} />
          </Card>
        </section>

        <div className="flex flex-col gap-(--space-stack)">
          {doorAgent && (
            <section aria-labelledby="equipe">
              <h2 id="equipe" className="h-sub mb-1">
                {t.team.title}
              </h2>
              <p className="mb-4 text-muted">{t.team.lead}</p>
              <div className="flex flex-wrap gap-3">
                <Button asChild>
                  <Link href="/accueil">{t.team.door}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/staff/guichet">{t.team.desk}</Link>
                </Button>
              </div>
            </section>
          )}
          <section aria-labelledby="enfants">
            <h2 id="enfants" className="h-sub mb-1">
              {t.children}
            </h2>
            <p className="mb-4 text-muted">{t.childrenLead}</p>
            {children && children.length > 0 ? (
              <ul className="mb-4 flex flex-col gap-3">
                {children.map((child) => {
                  const status = linkStatus.get(child.id) ?? "pending_verification";
                  return (
                    <li key={child.id}>
                      <Card className="flex flex-col gap-1">
                        <strong>
                          {child.first_name} {child.last_name}
                        </strong>
                        <span className="text-sm text-muted">
                          {formatCalendarDate(toCalendarDate(child.birth_date))}
                        </span>
                        <span className="text-sm font-medium text-warning">{t.linkStatus[status]}</span>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {/* Optional: folded behind one action so an empty box does not sit on every visit. */}
            <details className="group rounded-field border border-line bg-surface">
              <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-bold text-forest">
                <Plus aria-hidden className="size-5 transition-transform group-open:rotate-45" />
                {t.addChild}
              </summary>
              <div className="border-t border-line p-4">
                <AddChildForm />
              </div>
            </details>
          </section>

          <section aria-labelledby="securite">
            <h2 id="securite" className="h-sub mb-4">
              {t.security}
            </h2>
            <SignOutButtons />
          </section>
        </div>
      </div>
    </PageShell>
  );
}
