"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { sec_notifications } from "@/messages/sections/notifications";
import type { NotificationView } from "./catalog";

const messages = { notifications: sec_notifications } as const;

const t = messages.notifications;

/** Notifications grouped by day. Used by the bell panel (client) and the /notifications page (server). */
export function NotificationList({
  groups,
  onOpen,
  dark = false,
}: {
  groups: { day: string; items: NotificationView[] }[];
  onOpen?: (item: NotificationView) => void;
  dark?: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <section key={group.day} aria-label={group.day}>
          <h3
            className={cn("mb-2 text-sm font-semibold first-letter:uppercase", dark ? "text-white/70" : "text-muted")}
          >
            {group.day}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {group.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  onClick={() => onOpen?.(item)}
                  className={cn(
                    "press flex min-h-14 items-start gap-3 rounded-2xl px-3 py-2.5",
                    dark ? "hover:bg-white/8" : "hover:bg-paper",
                    item.unread && (dark ? "bg-white/6" : "bg-forest-bg/60"),
                  )}
                >
                  <span
                    aria-hidden
                    className={cn("mt-2 size-2.5 shrink-0 rounded-full", item.unread ? "bg-coral" : "bg-transparent")}
                  />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block break-words", item.unread ? "font-bold" : "font-medium")}>
                      {item.title}
                      {item.unread && <span className="sr-only"> ({t.unreadMark})</span>}
                    </span>
                    {item.body && (
                      <span className={cn("block text-sm break-words", dark ? "text-white/75" : "text-muted")}>
                        {item.body}
                      </span>
                    )}
                  </span>
                  <time className={cn("shrink-0 text-sm tabular-nums", dark ? "text-white/60" : "text-muted")}>
                    {item.time}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
