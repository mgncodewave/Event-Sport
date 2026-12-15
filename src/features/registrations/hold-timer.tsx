"use client";

import { Timer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { sec_registration } from "@/messages/sections/registration";
import { ONLINE_HOLD_MINUTES, formatCountdown } from "./status";

const messages = { registration: sec_registration } as const;

const t = messages.registration.hold;

/**
 * Countdown of an online hold. The server gives the seconds left (the browser clock is never trusted for the
 * start); when it reaches zero the page is read again and shows the file as expired. A screen reader hears the
 * remaining minutes once a minute, not every second.
 */
export function HoldTimer({ initialSeconds }: { initialSeconds: number }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    const end = Date.now() + initialSeconds * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(left);
      if (left === 0) {
        clearInterval(id);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [initialSeconds, router]);

  const total = ONLINE_HOLD_MINUTES * 60;
  const ratio = Math.min(1, seconds / total);
  const minutes = Math.ceil(seconds / 60);
  return (
    <div className="flex flex-col gap-2" role="timer" aria-label={t.timerLabel}>
      <p className="flex items-center gap-3">
        <Timer aria-hidden className="size-6 text-warning" />
        <span className="text-4xl font-extrabold text-ink tabular-nums">{formatCountdown(seconds)}</span>
        <span className="text-sm text-muted">{t.timerLabel}</span>
      </p>
      <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-neutral-bg">
        <span className="block h-full bg-coral" style={{ width: `${ratio * 100}%` }} />
      </span>
      <span className="sr-only" aria-live="polite">
        {seconds === 0 ? t.timerEnded : `${minutes} min`}
      </span>
    </div>
  );
}
