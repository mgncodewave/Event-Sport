"use client";

import { Download, Printer, RefreshCw, WifiOff } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { referenceOf } from "@/features/registrations/status";
import { parsePublicKeys, verifyTicketToken } from "@/lib/crypto/ticket";
import { formatDayTime } from "@/lib/dates";
import type { ApiErrorBody } from "@/lib/errors";
import { sec_tickets } from "@/messages/sections/tickets";
import { prepareOffline } from "./offline";
import { qrMatrix, qrPath, qrPng } from "./qr";
import { forgetTicket, readTicket, saveTicket } from "./store";
import type { TicketView } from "./types";

const messages = { tickets: sec_tickets } as const;

const t = messages.tickets;

type Source = "online" | "stored";

/**
 * S09: the ticket. Drawn from the view the server gave, or, without network, from what this phone stored. The signature
 * is checked here too (public keys only): a QR the phone cannot verify is not shown as valid. The server stays the
 * authority at the door (T22, T23).
 */
export function TicketScreen({ registrationId, initial }: { registrationId: string; initial: TicketView | null }) {
  const [view, setView] = useState<TicketView | null>(initial);
  const [source, setSource] = useState<Source>("online");
  const [loaded, setLoaded] = useState(initial !== null);
  const [busy, setBusy] = useState<"refresh" | "reissue" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReissue, setConfirmReissue] = useState(false);

  // Keep what the server gave (or read what the phone has when the page itself came from the offline shell).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (initial) {
        if (initial.status === "active" && initial.token) await saveTicket(initial);
        else await forgetTicket(registrationId);
        void prepareOffline();
        return;
      }
      const stored = await readTicket(registrationId);
      if (cancelled) return;
      if (stored) {
        setView(stored);
        setSource("stored");
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [initial, registrationId]);

  const refresh = useCallback(async () => {
    if (!view) return;
    setBusy("refresh");
    setNotice(null);
    try {
      const response = await fetch(`/api/billets/${view.ticketId}`, { credentials: "same-origin", cache: "no-store" });
      if (response.ok) {
        const next = (await response.json()) as TicketView;
        if (next.status === "active" && next.token) await saveTicket(next);
        else await forgetTicket(registrationId);
        setView(next);
        setSource("online");
      } else if (response.status === 404) {
        await forgetTicket(registrationId);
        setView(null);
        setNotice(t.gone);
      } else {
        setNotice(t.refreshFailed);
      }
    } catch {
      setNotice(t.refreshFailed);
    } finally {
      setBusy(null);
    }
  }, [registrationId, view]);

  // Back online: bring the ticket up to date (it may have been voided meanwhile).
  useEffect(() => {
    const onOnline = () => void refresh();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [refresh]);

  async function reissue() {
    if (!view) return;
    setBusy("reissue");
    setNotice(null);
    setConfirmReissue(false);
    try {
      const response = await fetch(`/api/billets/${view.ticketId}/reemettre`, {
        method: "POST",
        credentials: "same-origin",
      });
      if (response.ok) {
        const next = (await response.json()) as TicketView;
        if (next.token) await saveTicket(next);
        setView(next);
        setSource("online");
      } else {
        const error = (await response.json().catch(() => null)) as ApiErrorBody | null;
        const known = t.reissueErrors as Record<string, string>;
        setNotice(known[error?.code ?? ""] ?? t.reissueErrors.generic);
      }
    } catch {
      setNotice(t.reissueErrors.generic);
    } finally {
      setBusy(null);
    }
  }

  const verified = useMemo(() => {
    if (!view?.token) return null;
    const result = verifyTicketToken(view.token, parsePublicKeys(view.publicKeys));
    return result.ok && result.ticketId === view.ticketId;
  }, [view]);

  const matrix = useMemo(() => (view?.token && verified ? qrMatrix(view.token) : null), [view, verified]);

  if (!view) {
    if (!loaded) return <p role="status">{t.offline.reading}</p>;
    return (
      <Card className="flex flex-col gap-3">
        <h2 className="h-sub">{t.offline.noneTitle}</h2>
        <p className="text-muted">{notice ?? t.offline.noneText}</p>
        <Button asChild variant="secondary" size="sm" className="self-start">
          <Link href={`/inscriptions/${registrationId}`}>{t.openFile}</Link>
        </Button>
      </Card>
    );
  }

  const who = view.participantName;
  const reference = referenceOf(view.registrationId);

  async function download() {
    if (!view?.token) return;
    const blob = await qrPng(view.token);
    if (!blob) return;
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `billet-${reference}.png`;
    link.click();
    URL.revokeObjectURL(href);
  }

  return (
    <div className="flex flex-col gap-4">
      {source === "stored" && (
        <p role="status" className="flex items-start gap-2 rounded-field bg-warning-bg p-3 text-sm text-warning">
          <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            {t.offline.banner} {t.offline.updatedAt(formatDayTime(new Date(view.fetchedAt)))}
          </span>
        </p>
      )}

      <article
        aria-labelledby="ticket-title"
        className="ticket-sheet theme-day relative flex max-w-md flex-col overflow-hidden rounded-[1.75rem] bg-surface text-ink shadow-lift print:max-w-xl print:rounded-none print:shadow-none"
      >
        <header className="relative flex flex-col gap-2 overflow-hidden bg-[#0b1714] px-6 pt-5 pb-6 text-white print:bg-white print:text-black">
          <span
            aria-hidden
            className="absolute -right-10 bottom-2 h-3 w-2/3 -rotate-[10deg] bg-[#b8f23b] print:hidden"
          />
          <span
            aria-hidden
            className="absolute -right-10 -bottom-1 h-2 w-2/3 -rotate-[10deg] bg-[#ff704d] print:hidden"
          />
          <p className="text-sm font-bold tracking-[0.14em] text-[#b8f23b] uppercase print:text-black">
            {t.sheet.brand}
          </p>
          <h2 id="ticket-title" className="font-display text-2xl leading-tight font-bold break-words uppercase">
            {view.eventName}
          </h2>
          <p
            className={`inline-flex items-center gap-2 self-start rounded-full px-3 py-1 text-sm font-bold ${
              view.status === "active" ? "bg-[#b8f23b] text-[#050d0b]" : "bg-white/15 text-white"
            } print:bg-white print:text-black`}
            data-ticket-status={view.status}
          >
            {t.status[view.status]}
          </p>
        </header>

        <div className="flex flex-col items-center px-6 pt-6">
          {matrix && view.status === "active" ? (
            <div className="w-full max-w-72 rounded-2xl border border-line bg-white p-3 shadow-soft-sm">
              <QrSvg matrix={matrix} label={t.qrLabel(who, view.eventName)} />
            </div>
          ) : (
            <p className="w-full rounded-field bg-neutral-bg p-4">
              {view.status === "used"
                ? t.statusNote.used
                : view.status === "revoked"
                  ? t.statusNote.revoked
                  : t.pendingTitle}
              {verified === false && view.status === "active" ? ` ${t.check.bad}` : null}
            </p>
          )}
        </div>

        <div aria-hidden className="relative my-6 h-0 border-t-2 border-dashed border-line print:hidden">
          <span className="absolute -top-3 -left-3 size-6 rounded-full bg-paper" />
          <span className="absolute -top-3 -right-3 size-6 rounded-full bg-paper" />
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 px-6">
          {(
            [
              [t.fields.participant, who],
              [t.fields.category, view.categoryLabel],
              [t.fields.session, `${view.sessionName}, ${formatDayTime(new Date(view.sessionStartsAt))}`],
              [t.fields.venue, view.venue],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted print:text-black">{label}</dt>
              <dd className="font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="px-6 pt-4 pb-6 text-sm text-muted print:text-black">
          {t.sheet.instruction} {t.sheet.reference(reference)}
        </p>
      </article>

      {view.status === "active" && (
        <>
          <p className="max-w-xl text-sm text-muted">{t.tip}</p>
          <p className="max-w-xl text-sm text-muted" role="status">
            {verified ? t.check.ok : null} {t.offline.updatedAt(formatDayTime(new Date(view.fetchedAt)))}
          </p>
        </>
      )}

      {notice && (
        <p role="alert" className="max-w-xl text-sm font-medium text-danger">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-3 print:hidden">
        {view.status === "active" && verified && (
          <>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer aria-hidden className="size-4" />
              {t.print}
            </Button>
            <Button variant="secondary" size="sm" onClick={download}>
              <Download aria-hidden className="size-4" />
              {t.download}
            </Button>
          </>
        )}
        <Button variant="ghost" size="sm" loading={busy === "refresh"} onClick={refresh}>
          <RefreshCw aria-hidden className="size-4" />
          {busy === "refresh" ? t.refreshing : t.refresh}
        </Button>
        {view.status === "active" && source === "online" && !confirmReissue && (
          <Button variant="ghost" size="sm" loading={busy === "reissue"} onClick={() => setConfirmReissue(true)}>
            {busy === "reissue" ? t.reissuing : t.reissue}
          </Button>
        )}
      </div>

      {confirmReissue && (
        <div
          role="group"
          aria-label={t.reissue}
          className="flex max-w-xl flex-col gap-3 rounded-field border border-line p-4 print:hidden"
        >
          <p>{t.reissueConfirm}</p>
          <div className="flex flex-wrap gap-3">
            <Button size="sm" onClick={reissue}>
              {t.reissueYes}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmReissue(false)}>
              {t.reissueNo}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function QrSvg({ matrix, label }: { matrix: boolean[][]; label: string }) {
  const { d, size } = qrPath(matrix);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto aspect-square w-full max-w-80 bg-surface"
    >
      <path d={d} fill="#000" />
    </svg>
  );
}
