"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Banknote, CheckCircle2, Receipt, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import { FormField, Input } from "@/components/ui/form-field";
import { Badge } from "@/components/ui/status-badge";
import { apiPost } from "@/lib/api/client";
import { formatDayTime, formatTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { sec_payments } from "@/messages/sections/payments";
import { lookupDesk, openCashSession } from "./desk-actions";
import type { DeskResult } from "./desk-types";

const messages = { payments: sec_payments } as const;

const t = messages.payments.desk;

type Refusal = keyof typeof t.refusals;
const isRefusal = (code: string | undefined): code is Refusal => !!code && code in t.refusals;

interface Collected {
  paymentId: string;
  receiptNumber: number;
  amountFcfa: number;
}

/**
 * S15, the desk. Opening the cash, finding a file and collecting are three separate steps; the amount is never typed
 * (it is the file's own), and the screen only reports what the database accepted: the receipt number comes from it.
 */
export function DeskPanel({
  eventId,
  sessionOpen,
  openedAt,
  otherEventOpen,
}: {
  eventId: string;
  sessionOpen: boolean;
  openedAt: string | null;
  otherEventOpen: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string>();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DeskResult[] | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Collected | null>(null);

  function open() {
    setMessage(undefined);
    startTransition(async () => {
      const outcome = await openCashSession(eventId);
      if (!outcome.ok) return setMessage(outcome.message);
      router.refresh();
    });
  }

  function search(event: FormEvent) {
    event.preventDefault();
    setFieldError(undefined);
    setMessage(undefined);
    setDone(null);
    if (query.trim().length < 3) return setFieldError(t.search.tooShort);
    startTransition(async () => {
      const outcome = await lookupDesk({ eventId, query });
      if (!outcome.ok) {
        setResults(null);
        return setMessage(outcome.message);
      }
      setResults(outcome.data);
    });
  }

  async function collect(target: DeskResult) {
    setBusy(true);
    setMessage(undefined);
    const response = await apiPost<{
      ok: boolean;
      code: string;
      paymentId: string | null;
      receiptNumber: number | null;
      amountFcfa: number | null;
    }>("/api/guichet/encaisser", { registrationId: target.registrationId });
    setBusy(false);
    setConfirming(null);
    if (!response.ok) {
      setMessage(response.offline ? t.errors.network : t.errors.generic);
      return;
    }
    const { data } = response;
    if (!data.ok || !data.paymentId || data.receiptNumber === null || data.amountFcfa === null) {
      setMessage(isRefusal(data.code) ? t.refusals[data.code] : t.errors.generic);
      return;
    }
    setDone({ paymentId: data.paymentId, receiptNumber: data.receiptNumber, amountFcfa: data.amountFcfa });
    setResults(null);
    setQuery("");
    router.refresh();
  }

  if (!sessionOpen) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="h-sub">{t.session.closedTitle}</h2>
        {otherEventOpen ? (
          <p role="alert" className="rounded-field bg-warning-bg px-4 py-3 font-medium text-warning">
            {t.session.otherEvent}
          </p>
        ) : (
          <>
            <p className="max-w-prose">{t.session.closedLead}</p>
            {message && (
              <p role="alert" className="font-medium text-danger">
                {message}
              </p>
            )}
            <Button onClick={open} loading={pending} className="self-start">
              <Banknote aria-hidden className="size-5" />
              {t.session.open}
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="h-sub flex items-center gap-2">
          <Banknote aria-hidden className="size-5 text-green" />
          {t.session.openedTitle}
        </h2>
        {openedAt && <p className="text-muted">{t.session.openedAt(formatTime(new Date(openedAt)))}</p>}
      </div>

      {done && (
        <div role="status" className="flex flex-col gap-2 rounded-field border border-green/40 bg-green-bg p-4">
          <p className="flex items-center gap-2 font-bold text-green-ink">
            <CheckCircle2 aria-hidden className="size-5" />
            {t.done.title}
          </p>
          <p>{t.done.lead(done.receiptNumber, formatFcfa(done.amountFcfa))}</p>
          <Button asChild variant="secondary" size="sm" className="self-start">
            <Link href={`/staff/evenements/${eventId}/guichet/recu/${done.paymentId}`}>
              <Receipt aria-hidden className="size-4" />
              {t.done.receipt}
            </Link>
          </Button>
        </div>
      )}

      <form onSubmit={search} className="flex flex-col gap-3" noValidate>
        <FormField label={t.search.label} hint={t.search.hint} error={fieldError} required>
          {(field) => (
            <Input
              {...field}
              name="query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              inputMode="search"
              maxLength={60}
              icon={Search}
            />
          )}
        </FormField>
        <Button type="submit" variant="secondary" loading={pending} className="self-start">
          {pending ? t.search.searching : t.search.submit}
        </Button>
      </form>

      {message && (
        <p role="alert" className="rounded-field bg-danger-bg px-4 py-3 font-medium text-danger">
          {message}
        </p>
      )}

      {results && results.length === 0 && (
        <p role="status" className="rounded-field bg-paper px-4 py-3">
          {t.search.none}
        </p>
      )}

      {results && results.length > 0 && (
        <ul aria-label={t.search.resultsLabel} className="flex flex-col gap-3">
          {results.map((row) => {
            const amount = formatFcfa(row.amountFcfa);
            const expired = row.status === "expired";
            return (
              <li
                key={row.registrationId}
                className="flex flex-col gap-3 rounded-card border border-line p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col gap-1">
                  <p className="text-lg font-bold">{row.participantLabel}</p>
                  <p className="text-muted">
                    {row.categoryLabel} · <span className="font-mono">{t.result.code(row.deskCode)}</span>
                  </p>
                  <p className="flex flex-wrap items-center gap-2">
                    <Badge tone={expired ? "neutral" : "warning"} icon={Banknote}>
                      {t.result.status[row.status]}
                    </Badge>
                    {row.reservedUntil && !expired && (
                      <span className="text-sm text-muted">
                        {t.result.until(formatDayTime(new Date(row.reservedUntil)))}
                      </span>
                    )}
                    {expired && <span className="text-sm text-muted">{t.result.expired}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-2xl font-extrabold whitespace-nowrap text-ink tabular-nums">{amount}</span>
                  <Dialog
                    open={confirming === row.registrationId}
                    onOpenChange={(next) => !busy && setConfirming(next ? row.registrationId : null)}
                    title={t.confirm.title(amount)}
                    description={t.confirm.lead(row.participantLabel)}
                    trigger={
                      <Button aria-label={t.result.collectFor(row.participantLabel, amount)}>{t.result.collect}</Button>
                    }
                  >
                    <div className="flex flex-wrap justify-end gap-3">
                      <DialogClose asChild>
                        <Button variant="secondary" disabled={busy}>
                          {t.confirm.no}
                        </Button>
                      </DialogClose>
                      <Button onClick={() => collect(row)} loading={busy}>
                        {t.confirm.yes}
                      </Button>
                    </div>
                  </Dialog>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
