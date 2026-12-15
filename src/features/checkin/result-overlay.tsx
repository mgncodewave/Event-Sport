"use client";

import { CheckCircle2, Clock, HelpCircle, XCircle, type LucideIcon } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { sec_door } from "@/messages/sections/door";
import type { DoorVerdict } from "./decide";

const messages = { door: sec_door } as const;

const t = messages.door.result;

interface Look {
  tone: string;
  Icon: LucideIcon;
  title: string;
  detail: string | null;
  who: string | null;
  sub: string | null;
  ok: boolean;
}

function timeOf(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Libreville" });
}

export function lookOf(verdict: DoorVerdict): Look {
  switch (verdict.verdict) {
    case "accepted":
      return {
        tone: "bg-green-ink",
        Icon: CheckCircle2,
        title: t.accepted,
        detail: null,
        who: verdict.ticket.name,
        sub: verdict.ticket.category,
        ok: true,
      };
    case "waiting":
      return {
        tone: "bg-warning",
        Icon: Clock,
        title: t.waiting,
        detail: t.why[verdict.why],
        who: verdict.ticket.name,
        sub: verdict.ticket.category,
        ok: false,
      };
    case "already_used":
      return {
        tone: "bg-danger",
        Icon: XCircle,
        title: t.already,
        detail: t.usedAt(timeOf(verdict.at), verdict.gate),
        who: verdict.ticket.name,
        sub: verdict.ticket.category,
        ok: false,
      };
    case "wrong_session":
      return {
        tone: "bg-danger",
        Icon: XCircle,
        title: t.refused,
        detail: t.why.wrong_session,
        who: verdict.ticket.name,
        sub: verdict.ticket.category,
        ok: false,
      };
    case "revoked":
      return {
        tone: "bg-danger",
        Icon: XCircle,
        title: t.refused,
        detail: t.why.revoked,
        who: null,
        sub: null,
        ok: false,
      };
    case "not_in_list":
      return {
        tone: "bg-ink",
        Icon: HelpCircle,
        title: t.unknown,
        detail: t.why.not_in_list,
        who: null,
        sub: null,
        ok: false,
      };
    case "invalid":
      return {
        tone: "bg-danger",
        Icon: XCircle,
        title: t.invalid,
        detail: t.why[verdict.why],
        who: null,
        sub: null,
        ok: false,
      };
  }
}

/**
 * Full-screen answer of a scan (S21): colour AND wording AND icon, big enough to read at arm's length. A valid entry closes
 * itself after two seconds; every other answer waits for a tap, so a refusal is never missed.
 */
export function ResultOverlay({
  verdict,
  ms,
  onClose,
  onSearch,
}: {
  verdict: DoorVerdict;
  ms: number;
  onClose: () => void;
  onSearch: () => void;
}) {
  const look = lookOf(verdict);
  useEffect(() => {
    if (!look.ok) return;
    const timer = window.setTimeout(onClose, 2000);
    return () => window.clearTimeout(timer);
  }, [look.ok, onClose]);
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={look.title}
      data-verdict={verdict.verdict}
      className={cn("fixed inset-0 z-50 flex flex-col justify-between p-5 text-white", look.tone)}
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <look.Icon aria-hidden className="size-24" strokeWidth={2.5} />
        <p className="font-display text-4xl leading-tight font-extrabold">{look.title}</p>
        {look.who && <p className="text-3xl font-bold">{look.who}</p>}
        {look.sub && <p className="text-xl">{look.sub}</p>}
        {look.detail && <p className="max-w-md text-xl">{look.detail}</p>}
        <p className="text-sm opacity-90">{t.decisionTime(ms)}</p>
      </div>
      <div className="flex flex-col gap-3 pb-2">
        {verdict.verdict === "not_in_list" && (
          <Button variant="light" size="lg" block onClick={onSearch}>
            {t.search}
          </Button>
        )}
        <Button autoFocus variant="light" size="lg" block onClick={onClose} className="min-h-16 text-xl">
          {t.close}
        </Button>
      </div>
    </div>
  );
}
