"use client";

import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sec_help } from "@/messages/sections/help";
import { staffHelpTopicFor } from "./topic-for-path";

/** "Aide sur cette page": opens the staff help center on the topic of the current page. */
export function StaffHelpButton() {
  const pathname = usePathname();
  return (
    <Link
      href={`/staff/aide#${staffHelpTopicFor(pathname)}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white/90 hover:border-lime hover:text-lime"
    >
      <CircleHelp aria-hidden className="size-4" />
      {sec_help.pageButton}
    </Link>
  );
}
