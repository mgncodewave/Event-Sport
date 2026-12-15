import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";
import { getAuthContext } from "@/server/auth/guards";
import { sec_door } from "@/messages/sections/door";

const messages = { door: sec_door } as const;

const t = messages.door.pickEvent;

export const metadata: Metadata = { title: messages.door.title, robots: { index: false } };
export const instant = false;

/** The agent's events: the ones their door (or manager) role covers. One tap opens the door application of an event. */
export default async function DoorHomePage() {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/accueil");
  const grants = context.roles.filter((g) => g.role === "door_agent" || g.role === "event_manager");
  const wholeOrg = grants.some((g) => g.eventId === null);
  const ids = grants.flatMap((g) => (g.eventId ? [g.eventId] : []));
  let query = context.supabase.from("events").select("id, name").neq("status", "cancelled").order("name");
  if (!wholeOrg) query = query.in("id", ids.length > 0 ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = grants.length > 0 ? await query : { data: [] };
  const events = data ?? [];
  return (
    <div className="min-h-dvh bg-forest p-2 sm:p-3">
      <main id="contenu" className="mx-auto min-h-[calc(100dvh-1rem)] max-w-xl rounded-[1.75rem] bg-surface p-5 sm:p-8">
        <h1 className="h-section mb-2">{t.title}</h1>
        <p className="mb-6">{t.lead}</p>
        {events.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {events.map((event) => (
              <li key={event.id}>
                <Button asChild size="lg" block variant="secondary">
                  <Link href={`/accueil/${event.id}`} aria-label={t.openFor(event.name)}>
                    {event.name}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
