"use client";

import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sec_help } from "@/messages/sections/help";
import { participantHelpTopicFor } from "./participant-topic";

/** "Aide" in the header of the participant pages: opens the public help on the topic of the current page. */
export function ParticipantHelpLink() {
  const topic = participantHelpTopicFor(usePathname());
  return (
    <Link
      href={topic ? `/aide#${topic}` : "/aide"}
      aria-label={topic ? sec_help.pageButton : sec_help.navLabel}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold text-white/90 hover:bg-white/10 hover:text-lime"
    >
      <CircleHelp aria-hidden className="size-5" />
      <span className="max-sm:sr-only">{sec_help.navLabel}</span>
    </Link>
  );
}
