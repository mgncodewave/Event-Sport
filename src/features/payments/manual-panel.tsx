"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Copy, Send, ShieldCheck, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/choice";
import { FormField, Input } from "@/components/ui/form-field";
import { apiPost } from "@/lib/api/client";
import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { sec_payments } from "@/messages/sections/payments";
import {
  MAX_DECLARATIONS,
  PROOF_MAX_BYTES,
  declareSchema,
  localFromDate,
  manualStage,
  type DeclareInput,
  type ManualPaymentView,
  type Operator,
  type PaymentMethodView,
} from "./manual";
import { compressImage, dropDeclaration, queueDeclaration, queuedDeclaration } from "./manual-queue";

const messages = { payments: sec_payments } as const;

const t = messages.payments.manual;
const operatorLabel = (operator: Operator) => messages.payments.panel[operator];

type Refusal = keyof typeof t.refusals;
const refusal = (code: string | undefined) =>
  code && code in t.refusals ? t.refusals[code as Refusal] : t.errors.generic;

function formatPhone(e164: string): string {
  const n = e164.replace(/^\+241/, "");
  return `+241 ${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)}`;
}

function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="font-mono text-lg font-bold tracking-wide break-all text-ink">{value}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`${t.copy} : ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(
            () => setCopied(true),
            () => undefined,
          );
        }}
      >
        <Copy aria-hidden className="size-4" />
        {copied ? t.copied : t.copy}
      </Button>
    </span>
  );
}

async function sendDeclaration(input: DeclareInput) {
  return apiPost<{ ok: boolean; code: string }>("/api/paiements/manuel/declarer", input);
}

/**
 * E2, participant side: the instructions to pay by transfer, then "Déclarer mon paiement". A declaration typed without
 * network waits on the phone and leaves on its own when the connection comes back. The state shown always comes from
 * the server (the page is reloaded after each answer).
 */
export function ManualPaymentPanel({
  registrationId,
  amountFcfa,
  methods,
  payment,
  receivedFcfa,
}: {
  registrationId: string;
  /** What the file costs (the payment, once started, carries its own amount: a balance after a partial payment). */
  amountFcfa: number;
  methods: PaymentMethodView[];
  payment: ManualPaymentView | null;
  receivedFcfa: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [operator, setOperator] = useState<Operator>(payment?.operator ?? methods[0]?.operator ?? "airtel");
  const [senderPhone, setSenderPhone] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [paidAt, setPaidAt] = useState(() => localFromDate(new Date()));
  const [proof, setProof] = useState<File | null>(null);
  const [queued, setQueued] = useState(false);

  // A declaration kept offline on this phone leaves when the network is back (and once at load if already online).
  const flush = useCallback(async () => {
    if (!payment) return;
    const waiting = queuedDeclaration(payment.id);
    if (!waiting || !navigator.onLine) {
      setQueued(!!waiting);
      return;
    }
    const result = await sendDeclaration(waiting);
    if (result.ok || !("offline" in result && result.offline)) {
      dropDeclaration(payment.id);
      setQueued(false);
      if (result.ok && result.data.ok) setNotice(t.queuedSent);
      else setError(refusal(result.ok ? result.data.code : result.error.code));
      router.refresh();
    }
  }, [payment, router]);

  useEffect(() => {
    // Deferred: the first look at the queue happens after the first paint, like a network event would.
    const first = setTimeout(() => void flush(), 0);
    const online = () => void flush();
    window.addEventListener("online", online);
    return () => {
      clearTimeout(first);
      window.removeEventListener("online", online);
    };
  }, [flush]);

  const start = async () => {
    setBusy(true);
    setError(null);
    const result = await apiPost<{ ok: boolean; code: string }>("/api/paiements/manuel/demarrer", { registrationId });
    setBusy(false);
    if (result.ok && result.data.ok) router.refresh();
    else setError(result.ok ? refusal(result.data.code) : result.offline ? t.errors.network : t.errors.generic);
  };

  const declare = async (event: FormEvent) => {
    event.preventDefault();
    if (!payment) return;
    setError(null);
    setNotice(null);
    const input: DeclareInput = { paymentId: payment.id, operator, senderPhone, transactionId, paidAt };
    const parsed = declareSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        next[key] =
          key === "senderPhone" ? t.errors.phone : key === "transactionId" ? t.errors.transaction : t.errors.date;
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    if (!navigator.onLine) {
      queueDeclaration(input);
      setQueued(true);
      return;
    }
    setBusy(true);
    const result = await sendDeclaration(input);
    if (!result.ok && result.offline) {
      queueDeclaration(input);
      setQueued(true);
      setBusy(false);
      return;
    }
    if (!result.ok) {
      setBusy(false);
      if (result.error.code === "VALIDATION") setFieldErrors({ senderPhone: t.errors.phone });
      else setError(t.errors.generic);
      return;
    }
    if (!result.data.ok) {
      setBusy(false);
      setError(refusal(result.data.code));
      return;
    }
    if (proof) {
      const small = await compressImage(proof, PROOF_MAX_BYTES);
      const form = new FormData();
      form.set("paymentId", payment.id);
      if (small) form.set("file", small, "capture.jpg");
      const sent = small
        ? await fetch("/api/paiements/manuel/preuve", { method: "POST", body: form, credentials: "same-origin" })
            .then((r) => r.json() as Promise<{ ok?: boolean }>)
            .catch(() => ({ ok: false }))
        : { ok: false };
      if (!sent.ok) setNotice(t.errors.proofFailed);
    }
    setBusy(false);
    router.refresh();
  };

  if (!payment) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="h-sub">{t.title}</h2>
        <p>{t.lead(formatFcfa(amountFcfa))}</p>
        {error && (
          <p role="alert" className="font-medium text-danger">
            {error}
          </p>
        )}
        <Button onClick={start} loading={busy} className="self-start">
          {busy ? t.starting : t.start}
        </Button>
      </div>
    );
  }

  const now = new Date();
  const stage = manualStage(payment, now);
  const left = MAX_DECLARATIONS - payment.declarationCount;
  const canDeclare = (stage === "awaiting" || stage === "needs_info" || stage === "rejected") && left > 0;
  const amount = formatFcfa(payment.amountFcfa);
  const StageIcon =
    stage === "declared"
      ? Clock
      : stage === "rejected" || stage === "expired"
        ? XCircle
        : stage === "needs_info"
          ? TriangleAlert
          : CheckCircle2;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="h-sub">{t.title}</h2>
        <p role="status" className="flex items-center gap-2 font-bold">
          <StageIcon aria-hidden className="size-5 shrink-0" />
          {t.states[stage]}
        </p>
        {receivedFcfa > 0 && <p>{t.balance(formatFcfa(receivedFcfa), amount)}</p>}
        {notice && <p className="text-sm text-muted">{notice}</p>}
      </div>

      {stage === "declared" && <p>{t.declaredLead}</p>}
      {stage === "expired" && <p>{t.expiredLead}</p>}
      {(stage === "needs_info" || stage === "rejected") && payment.decisionNote && (
        <div className="rounded-field border border-warning/40 bg-warning-bg p-3">
          <p className="font-bold">{t.noteLabel}</p>
          <p className="break-words">{payment.decisionNote}</p>
          <p className="mt-1 text-sm">{t.redeclare}</p>
        </div>
      )}

      {stage !== "declared" && stage !== "expired" && (
        <section aria-labelledby="manual-instructions" className="flex flex-col gap-3">
          <h3 id="manual-instructions" className="font-bold">
            {t.lead(amount)}
          </h3>
          <dl className="grid grid-cols-1 gap-y-1 sm:grid-cols-[auto_1fr] sm:gap-x-6 sm:gap-y-2">
            <dt className="text-sm text-muted">{t.amount}</dt>
            <dd className="text-xl font-extrabold text-ink tabular-nums">{amount}</dd>
            <dt className="text-sm text-muted">{t.reference}</dt>
            <dd>
              <CopyValue value={payment.reference} label={t.reference} />
            </dd>
            {payment.deadline && (
              <>
                <dt className="text-sm text-muted">{t.deadline}</dt>
                <dd className="font-medium">{formatDayTime(new Date(payment.deadline))}</dd>
              </>
            )}
          </dl>
          <ul className="flex flex-col gap-3">
            {methods.map((method) => (
              <li key={method.operator} className="rounded-field border border-line p-3">
                <p className="font-bold">{operatorLabel(method.operator)}</p>
                <p className="text-sm text-muted">{t.to}</p>
                <CopyValue value={formatPhone(method.phone)} label={`${t.to} ${operatorLabel(method.operator)}`} />
                <p className="text-sm">
                  <span className="text-muted">{t.beneficiary} : </span>
                  <span className="font-medium">{method.beneficiary}</span>
                </p>
                {method.instructions && (
                  <p className="mt-1 text-sm break-words whitespace-pre-line">
                    <span className="text-muted">{t.organizerNote} : </span>
                    {method.instructions}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <h3 className="font-bold">{t.stepsTitle}</h3>
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {t.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="flex items-start gap-2 text-sm text-muted">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.neverPin}
          </p>
        </section>
      )}

      {canDeclare && (
        <form onSubmit={declare} className="flex flex-col gap-4 border-t border-line pt-4" noValidate>
          <h3 className="font-bold">{t.declareTitle}</h3>
          <p className="text-sm text-muted">{t.declareLead}</p>
          <RadioGroup
            legend={t.operator}
            value={operator}
            onValueChange={(value) => setOperator(value as Operator)}
            options={methods.map((method) => ({ value: method.operator, label: operatorLabel(method.operator) }))}
          />
          <FormField label={t.senderPhone} hint={t.senderHint} error={fieldErrors.senderPhone} required>
            {(field) => (
              <div className="flex items-center gap-2">
                <span aria-hidden className="font-medium text-muted">
                  +241
                </span>
                <Input
                  {...field}
                  name="senderPhone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={14}
                  value={senderPhone}
                  onChange={(event) => setSenderPhone(event.target.value)}
                />
              </div>
            )}
          </FormField>
          <FormField label={t.transactionId} hint={t.transactionHint} error={fieldErrors.transactionId} required>
            {(field) => (
              <Input
                {...field}
                name="transactionId"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={60}
                value={transactionId}
                onChange={(event) => setTransactionId(event.target.value)}
              />
            )}
          </FormField>
          <FormField label={t.paidAt} error={fieldErrors.paidAt} required>
            {(field) => (
              <Input
                {...field}
                name="paidAt"
                type="datetime-local"
                value={paidAt}
                max={localFromDate(now)}
                onChange={(event) => setPaidAt(event.target.value)}
              />
            )}
          </FormField>
          <FormField label={t.proof} hint={t.proofHint}>
            {(field) => (
              <Input
                {...field}
                name="proof"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setProof(event.target.files?.[0] ?? null)}
              />
            )}
          </FormField>
          {payment.declarationCount > 0 && <p className="text-sm text-muted">{t.attempts(left)}</p>}
          {queued && (
            <p role="status" className="font-medium">
              {t.queued}
            </p>
          )}
          {error && (
            <p role="alert" className="font-medium text-danger">
              {error}
            </p>
          )}
          <Button type="submit" loading={busy} block disabled={queued}>
            <Send aria-hidden className="size-4" />
            {busy ? t.sending : t.submit}
          </Button>
        </form>
      )}
      {!canDeclare && error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
