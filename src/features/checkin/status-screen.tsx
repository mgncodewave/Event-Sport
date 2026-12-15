"use client";

import { Lock, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sec_door } from "@/messages/sections/door";
import { CLOCK_ALERT_MS, type DoorSession } from "./door";

const messages = { door: sec_door } as const;

const t = messages.door.status;

function time(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Libreville" })
    : "—";
}

/** State of the phone: network, passes waiting to be sent, clock check, list age, and the way out. */
export function StatusScreen({
  session,
  online,
  syncing,
  conflicts,
  onSync,
  onRefresh,
  onLock,
  onEnd,
  notice,
}: {
  session: DoorSession;
  online: boolean;
  syncing: boolean;
  conflicts: number;
  onSync: () => void;
  onRefresh: () => void;
  onLock: () => void;
  onEnd: () => void;
  notice: string | null;
}) {
  const offset = session.meta.clockOffsetMs;
  return (
    <div className="flex flex-col gap-5">
      <h2 className="h-sub">{t.title}</h2>
      <p className="flex items-center gap-2 text-lg font-semibold">
        {online ? <Wifi aria-hidden className="size-5" /> : <WifiOff aria-hidden className="size-5" />}
        {online ? t.online : t.offline}
      </p>
      <p className="text-lg font-semibold" data-testid="pending-count">
        {session.pending > 0 ? t.pending(session.pending) : t.upToDate}
      </p>
      <p>{session.meta.lastSyncAt ? t.lastSync(time(session.meta.lastSyncAt)) : t.neverSynced}</p>
      <p>{t.list(session.manifest.tickets.length, time(session.meta.lastManifestAt))}</p>
      {offset !== null && Math.abs(offset) > CLOCK_ALERT_MS ? (
        <p role="alert" className="rounded-2xl bg-warning-bg p-3 font-semibold text-warning">
          {t.clockBad(Math.round(Math.abs(offset) / 1000))}
        </p>
      ) : (
        offset !== null && <p>{t.clockOk}</p>
      )}
      {conflicts > 0 && (
        <p role="alert" className="rounded-2xl bg-danger-bg p-3 font-semibold text-danger">
          {t.conflicts(conflicts)}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <p className="text-sm text-muted">{t.paper}</p>
      <div className="flex flex-col gap-3">
        <Button size="lg" block onClick={onSync} loading={syncing} disabled={!online}>
          {syncing ? t.syncing : t.syncNow}
        </Button>
        <Button variant="secondary" size="lg" block onClick={onRefresh} disabled={!online}>
          {t.refresh}
        </Button>
        <Button variant="secondary" size="lg" block onClick={onLock}>
          <Lock aria-hidden className="size-4" />
          {t.lock}
        </Button>
        <Button variant="danger" size="md" block onClick={onEnd}>
          {t.end}
        </Button>
      </div>
    </div>
  );
}
