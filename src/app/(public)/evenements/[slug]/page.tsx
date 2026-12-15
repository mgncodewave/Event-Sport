import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PublicShell } from "@/components/app/public-shell";
import { EventView } from "@/features/catalog/event-view";
import { eventPath, firstDayLabel, metaDescription } from "@/features/catalog/share";
import { publicEnv } from "@/lib/env";
import { findPublicEvent } from "@/server/catalog/find";
import { loadEventDetail } from "@/server/catalog/queries";
import { sec_event } from "@/messages/sections/event";
import { sec_app } from "@/messages/sections/app";

const messages = { event: sec_event, app: sec_app } as const;

const t = messages.event;

export async function generateMetadata({ params }: PageProps<"/evenements/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const event = await findPublicEvent(slug);
  if (!event) notFound(); // before anything is sent: the response is a real 404 for search engines
  const description = metaDescription(event);
  return {
    title: event.name,
    description,
    alternates: { canonical: eventPath(event.slug) },
    openGraph: {
      type: "website",
      siteName: messages.app.name,
      locale: "fr_FR",
      title: event.name,
      description,
      url: eventPath(event.slug),
    },
    twitter: { card: "summary_large_image", title: event.name, description },
  };
}

export const instant = false;

/** S03 Page événement. */
export default async function EventPage({ params }: PageProps<"/evenements/[slug]">) {
  await connection(); // the database and the clock are read at request time only, never while building the site
  const { slug } = await params;
  const event = await findPublicEvent(slug);
  if (!event) notFound();
  const detail = await loadEventDetail(event.id);
  const now = new Date();
  const lead = [firstDayLabel(event), event.venue].filter(Boolean).join(" · ");

  return (
    <PublicShell
      current="events"
      title={event.name}
      lead={lead || undefined}
      back={{ href: "/evenements", label: t.back }}
      badges={
        <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-sm leading-6 font-bold">
          {event.sport}
        </span>
      }
    >
      <EventView event={event} detail={detail} now={now} baseUrl={publicEnv().NEXT_PUBLIC_APP_URL} />
    </PublicShell>
  );
}
