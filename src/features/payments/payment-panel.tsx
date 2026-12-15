"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Receipt, ShieldCheck, Smartphone, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/choice";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { formatFcfa } from "@/lib/money";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { formatCountdown } from "@/features/registrations/status";
import { sec_payments } from "@/messages/sections/payments";
import { nextPollDelay } from "./polling";
import { SANDBOX_SCENARIOS } from "./schemas";
import type { InitiateResponse, PaymentView } from "./types";

const messages = { payments: sec_payments } as const;

const t = messages.payments;

type Refusal = keyof typeof t.refusals;
const isRefusal = (code: string | undefined): code is Refusal => !!code && code in t.refusals;

async function fetchPayment(id: string): Promise<PaymentView | null> {
  try {
    const response = await fetch(`/api/paiements/${id}`, { credentials: "same-origin", cache: "no-store" });
    return response.ok ? ((await response.json()) as PaymentView) : null;
  } catch {
    return null;
  }
}

/** Remaining seconds until a moment given by the server; shown, never trusted (the server decides what expired). */
function useSecondsUntil(iso: string | null): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!iso) return;
    const end = new Date(iso).getTime();
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [iso]);
  return seconds;
}

/**
 * S08, the waiting screen. The page asks the server again at a pace that slows down (and waits while the tab is hidden
 * or the phone offline); Realtime, when it connects, only makes the next question come sooner. What is shown always
 * comes from the database as read by its owner: a screen, a capture or a returned URL proves nothing (SEC-15).
 */
function usePaymentStatus(payment: PaymentView | null, onChange: (next: PaymentView) => void) {
  const id = payment?.id ?? null;
  const pending = payment?.status === "pending";
  const [offline, setOffline] = useState(false);
  const askNow = useRef<() => void>(() => {});
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (!id || !pending) return;
    let stopped = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const ask = async () => {
      if (stopped) return;
      clearTimeout(timer);
      if (!navigator.onLine) {
        setOffline(true);
      } else {
        const next = await fetchPayment(id);
        if (stopped) return;
        setOffline(false);
        if (next && next.status !== "pending") {
          onChangeRef.current(next);
          return;
        }
        if (next) onChangeRef.current(next);
      }
      attempt += 1;
      timer = setTimeout(ask, nextPollDelay(attempt, document.hidden));
    };
    askNow.current = () => {
      attempt = 0;
      void ask();
    };

    timer = setTimeout(ask, nextPollDelay(0, document.hidden));
    const wake = () => askNow.current();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);

    // Realtime is a bonus: any failure leaves the polling above in charge.
    let cleanup = () => {};
    try {
      const client = createSupabaseBrowserClient();
      const channel = client
        .channel(`payment-${id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "payments", filter: `id=eq.${id}` }, wake)
        .subscribe();
      cleanup = () => void client.removeChannel(channel);
    } catch {
      /* polling only */
    }

    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
      cleanup();
    };
  }, [id, pending]);

  return { offline, askNow: useCallback(() => askNow.current(), []) };
}

function Heading({ children, icon }: { children: string; icon: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h2 ref={ref} tabIndex={-1} className="h-sub flex items-center gap-2 outline-none">
      {icon}
      {children}
    </h2>
  );
}

export interface PaymentPanelProps {
  registrationId: string;
  amountFcfa: number;
  initial: PaymentView | null;
  /** The mock provider's sandbox is offered outside production only. */
  sandbox: boolean;
}

/** S07 (choose operator and number) and S08 (wait, then done / failed / expired) in one panel, on the file's page. */
export function PaymentPanel({ registrationId, amountFcfa, initial, sandbox }: PaymentPanelProps) {
  const router = useRouter();
  const [payment, setPayment] = useState<PaymentView | null>(initial);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [operator, setOperator] = useState("");
  const [phone, setPhone] = useState("");
  const [checkMessage, setCheckMessage] = useState<string>();

  const { offline, askNow } = usePaymentStatus(payment, (next) => {
    setPayment(next);
    if (next.status === "confirmed") router.refresh();
  });
  const secondsLeft = useSecondsUntil(payment?.status === "pending" ? payment.expiresAt : null);
  const amount = formatFcfa(amountFcfa);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setNotice(undefined);
    if (!operator) return setError(t.errors.operatorRequired);
    if (phone.replace(/\D/g, "").length < 8) return setError(t.errors.phoneInvalid);
    setBusy(true);
    const result = await apiPost<InitiateResponse>("/api/paiements/initier", {
      registrationId,
      operator,
      msisdn: phone,
    });
    setBusy(false);
    if (!result.ok) {
      if (result.offline) return setError(t.errors.network);
      if (result.error.code === "TROP_DE_REQUETES") return setError(t.errors.rateLimited);
      if (result.error.fields?.msisdn) return setError(t.errors.phoneInvalid);
      return setError(t.errors.generic);
    }
    const data = result.data;
    if (!data.ok || !data.paymentId) {
      setError(isRefusal(data.code) ? t.refusals[data.code] : t.errors.generic);
      if (data.code === "DEJA_PAYE" || data.code === "RESERVATION_EXPIREE" || data.code === "STATUT_INVALIDE") {
        router.refresh();
      }
      return;
    }
    if (data.reused) setNotice(t.waiting.reused);
    setPayment({
      id: data.paymentId,
      status: "pending",
      amountFcfa: data.amountFcfa ?? amountFcfa,
      expiresAt: data.expiresAt ?? null,
      payerMasked: data.payerMasked ?? null,
      receiptNumber: null,
    });
  }

  async function confirmFree() {
    setError(undefined);
    setBusy(true);
    const result = await apiPost<{ ok: boolean; code: string }>("/api/paiements/gratuit", { registrationId });
    setBusy(false);
    if (result.ok && result.data.ok) return router.refresh();
    setError(result.ok && isRefusal(result.data.code) ? t.refusals[result.data.code] : t.errors.generic);
  }

  async function checkNow() {
    if (!payment) return;
    setCheckMessage(t.waiting.checking);
    const result = await apiPost<{ checked: boolean; reason?: string; status: string }>(
      `/api/paiements/${payment.id}/verifier`,
      {},
    );
    if (result.ok && !result.data.checked && result.data.reason === "throttled") setCheckMessage(t.waiting.throttled);
    else setCheckMessage(t.waiting.stillWaiting);
    askNow();
  }

  async function play(scenario: (typeof SANDBOX_SCENARIOS)[number]) {
    if (!payment) return;
    setCheckMessage(undefined);
    await apiPost("/api/dev/paiements", { paymentId: payment.id, scenario });
    setCheckMessage(t.sandbox.played);
    askNow();
  }

  if (amountFcfa === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Heading icon={<CheckCircle2 aria-hidden className="size-5 text-green" />}>{t.panel.freeTitle}</Heading>
        <p>{t.panel.freeLead}</p>
        {error && (
          <p role="alert" className="font-medium text-danger">
            {error}
          </p>
        )}
        <Button onClick={confirmFree} loading={busy} className="self-start">
          {t.panel.freeSubmit}
        </Button>
      </div>
    );
  }

  if (payment?.status === "confirmed") {
    return (
      <div className="flex flex-col gap-3" role="status">
        <Heading icon={<CheckCircle2 aria-hidden className="size-6 text-green" />}>{t.confirmed.title}</Heading>
        <p>{t.confirmed.lead(payment.receiptNumber)}</p>
        <p className="font-medium">{t.confirmed.next}</p>
        <Button asChild variant="secondary" size="sm" className="self-start">
          <Link href={`/inscriptions/${registrationId}/recu`}>
            <Receipt aria-hidden className="size-4" />
            {t.confirmed.receipt}
          </Link>
        </Button>
      </div>
    );
  }

  if (payment?.status === "mismatch") {
    return (
      <div className="flex flex-col gap-3" role="status">
        <Heading icon={<TriangleAlert aria-hidden className="size-6 text-warning" />}>{t.mismatch.title}</Heading>
        <p>{t.mismatch.lead}</p>
      </div>
    );
  }

  // The 15 minutes passed on screen: shown as expired while the server catches up (its job, or the late credit, decides).
  const waiting = payment?.status === "pending" && secondsLeft !== 0;

  if (waiting && payment) {
    return (
      <div className="flex flex-col gap-4">
        <Heading icon={<Smartphone aria-hidden className="size-6 text-forest" />}>{t.waiting.title}</Heading>
        {notice && <p className="text-sm text-muted">{notice}</p>}
        <p>{payment.payerMasked ? t.waiting.lead(payment.payerMasked) : t.waiting.title}</p>
        <p className="flex items-center gap-3" role="timer" aria-label={t.waiting.timer}>
          <Clock aria-hidden className="size-6 text-warning" />
          <span className="text-4xl font-extrabold text-ink tabular-nums">{formatCountdown(secondsLeft ?? 0)}</span>
          <span className="text-sm text-muted">{t.waiting.timer}</span>
        </p>
        <p role="status" aria-live="polite" className="text-muted">
          {offline ? t.waiting.offline : (checkMessage ?? t.waiting.status)}
        </p>
        <Button variant="secondary" size="sm" onClick={checkNow} className="self-start">
          {t.waiting.checkNow}
        </Button>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t.panel.neverAsked}
        </p>
        {sandbox && (
          <div className="flex flex-col gap-2 rounded-field border border-dashed border-line p-3">
            <p className="font-medium">{t.sandbox.title}</p>
            <p className="text-sm text-muted">{t.sandbox.lead}</p>
            <div className="flex flex-wrap gap-2">
              {SANDBOX_SCENARIOS.map((scenario) => (
                <Button key={scenario} variant="ghost" size="sm" onClick={() => play(scenario)}>
                  {t.sandbox[scenario]}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const ended = payment?.status === "failed" ? "failed" : payment ? "expired" : null;
  return (
    <form onSubmit={pay} className="flex flex-col gap-4" noValidate>
      {ended && (
        <div role="status" className="flex flex-col gap-1 rounded-field border border-warning/40 bg-warning-bg p-3">
          <p className="flex items-center gap-2 font-bold">
            {ended === "failed" ? (
              <XCircle aria-hidden className="size-5 text-danger" />
            ) : (
              <Clock aria-hidden className="size-5 text-warning" />
            )}
            {t[ended].title}
          </p>
          <p>{t[ended].lead}</p>
        </div>
      )}
      <h2 className="h-sub">{t.panel.title}</h2>
      <p>{t.panel.lead(amount)}</p>
      <RadioGroup
        legend={t.panel.operator}
        value={operator}
        onValueChange={setOperator}
        options={[
          { value: "airtel", label: t.panel.airtel },
          { value: "moov", label: t.panel.moov },
        ]}
      />
      <FormField label={t.panel.phone} hint={t.panel.phoneHint} required>
        {(field) => (
          <div className="flex items-center gap-2">
            <span aria-hidden className="font-medium text-muted">
              {t.panel.phonePrefix}
            </span>
            <Input
              {...field}
              name="msisdn"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={14}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="07 12 34 56"
            />
          </div>
        )}
      </FormField>
      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
      <Button type="submit" loading={busy} block>
        {busy ? t.panel.sending : ended ? t[ended].retry : t.panel.submit(amount)}
      </Button>
      <p className="flex items-start gap-2 text-sm text-muted">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        {t.panel.neverAsked}
      </p>
    </form>
  );
}
