import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DoorApp } from "@/features/checkin/door-app";
import { getAuthContext } from "@/server/auth/guards";
import { sec_door } from "@/messages/sections/door";

const messages = { door: sec_door } as const;

export const metadata: Metadata = {
  title: messages.door.title,
  robots: { index: false },
  // The door application is a stand-alone screen on a phone: no zoom traps, no text a thumb can hit by mistake.
  other: { "mobile-web-app-capable": "yes" },
};
export const instant = false;

/**
 * S21 and S22. The page is an empty shell: it holds no person and does not require a session to load. The list comes from the encrypted store of the phone, so this
 * page can be served from the service worker's copy with no network.
 */
export default async function DoorEventPage({ params }: PageProps<"/accueil/[eventId]">) {
  const { eventId } = await params;
  if (!z.uuid().safeParse(eventId).success) notFound();
  // No redirect to the sign-in page: this shell must load with no network and holds nothing. The API refuses a visitor who is
  // not an agent of this event, and the screen then says to sign in.
  const context = await getAuthContext();
  const { data } = context
    ? await context.supabase.from("events").select("name").eq("id", eventId).maybeSingle()
    : { data: null };
  return (
    <div className="min-h-dvh bg-forest p-2 sm:p-3">
      <main id="contenu" className="min-h-[calc(100dvh-1rem)] rounded-[1.75rem] bg-surface text-ink">
        <DoorApp eventId={eventId} eventName={data?.name ?? messages.door.title} />
      </main>
    </div>
  );
}
