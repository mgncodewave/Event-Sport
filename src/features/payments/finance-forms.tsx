"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { RadioGroup } from "@/components/ui/choice";
import { Button } from "@/components/ui/button";
import { FormField, Input, NativeSelect, Textarea } from "@/components/ui/form-field";
import { Dialog, DialogClose } from "@/components/ui/overlays";
import {
  approveRefund,
  closeCashSession,
  markRefunded,
  rejectRefund,
  requestRefund,
  savePaymentSettings,
  settlePayment,
} from "./finance-actions";
import { REFUND_REASONS, type FinanceResult } from "./finance-schemas";
import type { RefundAction } from "./finance-rules";
import { sec_payments } from "@/messages/sections/payments";
import { sec_ui } from "@/messages/sections/ui";

const messages = { payments: sec_payments, ui: sec_ui } as const;

const t = messages.payments.finance;

/** Success in green text, failure in red with the way back when a fresh sign-in is needed (money actions ask for one). */
export function Outcome({ result, next }: { result: FinanceResult | null; next: string }) {
  if (!result) return null;
  if (result.ok) {
    return (
      <p role="status" className="font-medium text-green-ink">
        {result.message}
      </p>
    );
  }
  return (
    <div role="alert" className="flex flex-col gap-1 font-medium text-danger">
      <p>{result.message}</p>
      {result.reauth && (
        <Link
          href={`/staff/connexion?raison=second_facteur&suite=${encodeURIComponent(next)}`}
          className="self-start text-forest underline"
        >
          {t.errors.reauthLink}
        </Link>
      )}
    </div>
  );
}

/**
 * A modal with a form. The answer stays inside it (a refresh would remove the row that opened it), and the page is
 * refreshed only when the person closes the modal after a success.
 */
export function FormDialog({
  trigger,
  title,
  description,
  submitLabel,
  cancelLabel,
  danger = false,
  next,
  submit,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  submitLabel: string;
  cancelLabel: string;
  danger?: boolean;
  next: string;
  submit: () => Promise<FinanceResult>;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FinanceResult | null>(null);

  function change(value: boolean) {
    if (pending) return;
    if (!value && result?.ok) router.refresh();
    if (!value) setResult(null);
    setOpen(value);
  }
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    startTransition(async () => {
      try {
        setResult(await submit());
      } catch {
        setResult({ ok: false, message: t.errors.network });
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={change} trigger={trigger} title={title} description={description}>
      {result?.ok ? (
        <div className="flex flex-col gap-4">
          <Outcome result={result} next={next} />
          <DialogClose asChild>
            <Button className="self-end">{messages.ui.close}</Button>
          </DialogClose>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          {children}
          <Outcome result={result} next={next} />
          <div className="flex flex-wrap justify-end gap-3">
            <DialogClose asChild>
              <Button variant="secondary" disabled={pending}>
                {cancelLabel}
              </Button>
            </DialogClose>
            <Button type="submit" variant={danger ? "danger" : "primary"} loading={pending}>
              {submitLabel}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

const pageOf = (eventId: string, view: string) => `/staff/evenements/${eventId}/paiements?vue=${view}`;

/** RG-08: confirm or reject a Mobile Money payment that did not settle by itself, with a reason that stays in the log. */
export function SettleDialog({ eventId, paymentId, label }: { eventId: string; paymentId: string; label: string }) {
  const [action, setAction] = useState<"confirm" | "fail">("confirm");
  const [reason, setReason] = useState("");
  const [providerRef, setProviderRef] = useState("");
  const v = t.verify;
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="secondary" aria-label={`${v.decide} : ${label}`}>
          {v.decide}
        </Button>
      }
      title={v.dialogTitle}
      description={v.dialogLead}
      submitLabel={v.submit}
      cancelLabel={v.cancel}
      next={pageOf(eventId, "a-verifier")}
      submit={() => settlePayment({ eventId, paymentId, action, reason, providerRef: providerRef || undefined })}
    >
      <RadioGroup
        legend={v.action}
        value={action}
        onValueChange={(value) => setAction(value === "fail" ? "fail" : "confirm")}
        options={[
          { value: "confirm", label: v.confirm },
          { value: "fail", label: v.fail },
        ]}
      />
      <FormField label={v.reason} hint={v.reasonHint} required>
        {(field) => (
          <Textarea {...field} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3} />
        )}
      </FormField>
      {action === "confirm" && (
        <FormField label={v.providerRef} hint={v.providerRefHint}>
          {(field) => (
            <Input {...field} value={providerRef} onChange={(e) => setProviderRef(e.target.value)} maxLength={120} />
          )}
        </FormField>
      )}
    </FormDialog>
  );
}

/** A refund request on a confirmed payment whose file is no longer valid. */
export function RefundRequestDialog({
  eventId,
  paymentId,
  label,
}: {
  eventId: string;
  paymentId: string;
  label: string;
}) {
  const [reason, setReason] = useState<string>("error");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const r = t.refunds;
  const parsed = amount.trim() === "" ? undefined : Number(amount.replace(/\s/g, ""));
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="secondary" aria-label={`${r.askAction} : ${label}`}>
          {r.askAction}
        </Button>
      }
      title={r.askTitle}
      description={r.askLead}
      submitLabel={r.askSubmit}
      cancelLabel={r.cancel}
      next={pageOf(eventId, "paiements")}
      submit={() =>
        requestRefund({
          eventId,
          paymentId,
          reason,
          note: note || undefined,
          amountFcfa: parsed === undefined || Number.isNaN(parsed) ? undefined : parsed,
        })
      }
    >
      <FormField label={r.askReason} required>
        {(field) => (
          <NativeSelect
            {...field}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            options={REFUND_REASONS.map((value) => ({ value, label: r.reasons[value] }))}
          />
        )}
      </FormField>
      <FormField label={r.askAmount} hint={r.askAmountHint}>
        {(field) => (
          <Input
            {...field}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="numeric"
            maxLength={9}
          />
        )}
      </FormField>
      <FormField label={r.askNote} hint={r.askNoteHint}>
        {(field) => (
          <Textarea {...field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} />
        )}
      </FormField>
    </FormDialog>
  );
}

/** What can be done to one refund by the signed-in account: approve (one or two people), refuse, record the transfer. */
export function RefundActions({
  eventId,
  refundId,
  actions,
  label,
}: {
  eventId: string;
  refundId: string;
  actions: RefundAction[];
  label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FinanceResult | null>(null);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const r = t.refunds;
  const next = pageOf(eventId, "remboursements");

  function approve() {
    setResult(null);
    startTransition(async () => {
      try {
        const answer = await approveRefund({ eventId, refundId });
        setResult(answer);
        if (answer.ok) router.refresh();
      } catch {
        setResult({ ok: false, message: t.errors.network });
      }
    });
  }

  if (actions.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {actions.includes("approve") && (
          <Button size="sm" onClick={approve} loading={pending} aria-label={`${r.approve} : ${label}`}>
            {r.approve}
          </Button>
        )}
        {actions.includes("markPaid") && (
          <FormDialog
            trigger={
              <Button size="sm" aria-label={`${r.markPaid} : ${label}`}>
                {r.markPaid}
              </Button>
            }
            title={r.markPaid}
            submitLabel={r.confirmPaid}
            cancelLabel={r.cancel}
            next={next}
            submit={() => markRefunded({ eventId, refundId, reference })}
          >
            <FormField label={r.reference} hint={r.referenceHint} required>
              {(field) => (
                <Input {...field} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} />
              )}
            </FormField>
          </FormDialog>
        )}
        {actions.includes("reject") && (
          <FormDialog
            trigger={
              <Button size="sm" variant="secondary" aria-label={`${r.reject} : ${label}`}>
                {r.reject}
              </Button>
            }
            title={r.reject}
            submitLabel={r.confirmReject}
            cancelLabel={r.cancel}
            danger
            next={next}
            submit={() => rejectRefund({ eventId, refundId, note })}
          >
            <FormField label={r.rejectNote} hint={r.rejectHint} required>
              {(field) => (
                <Textarea {...field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} />
              )}
            </FormField>
          </FormDialog>
        )}
      </div>
      <Outcome result={result} next={next} />
    </div>
  );
}

/** Closing a cash: the closer counts the money and types what they counted, never what the book says. */
export function CloseCashDialog({ eventId, sessionId, label }: { eventId: string; sessionId: string; label: string }) {
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const c = t.cash;
  const value = counted.trim() === "" ? Number.NaN : Number(counted.replace(/\s/g, ""));
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={`${c.close} : ${label}`}>
          {c.close}
        </Button>
      }
      title={c.dialogTitle}
      description={c.dialogLead}
      submitLabel={c.submit}
      cancelLabel={c.cancel}
      next={pageOf(eventId, "caisses")}
      submit={() => closeCashSession({ eventId, sessionId, countedFcfa: value, note: note || undefined })}
    >
      <FormField label={c.counted} hint={c.countedHint} required>
        {(field) => (
          <Input
            {...field}
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            inputMode="numeric"
            maxLength={9}
            autoComplete="off"
          />
        )}
      </FormField>
      <FormField label={c.note} hint={c.noteHint}>
        {(field) => (
          <Textarea {...field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />
        )}
      </FormField>
    </FormDialog>
  );
}

/** The organization's limits. Read-only for everybody but its manager (the database refuses the others anyway). */
export function SettingsForm({
  eventId,
  organizationId,
  values,
  canEdit,
}: {
  eventId: string;
  organizationId: string;
  values: { doubleValidationFcfa: number; dailyCapFcfa: number; cashGapAlertFcfa: number };
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FinanceResult | null>(null);
  const [doubleValidation, setDoubleValidation] = useState(String(values.doubleValidationFcfa));
  const [dailyCap, setDailyCap] = useState(String(values.dailyCapFcfa));
  const [gapAlert, setGapAlert] = useState(String(values.cashGapAlertFcfa));
  const s = t.settings;
  const number = (text: string) => Number(text.replace(/\s/g, ""));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    startTransition(async () => {
      try {
        const answer = await savePaymentSettings({
          eventId,
          organizationId,
          doubleValidation: number(doubleValidation),
          dailyCap: number(dailyCap),
          gapAlert: number(gapAlert),
        });
        setResult(answer);
        if (answer.ok) router.refresh();
      } catch {
        setResult({ ok: false, message: t.errors.network });
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-4" noValidate>
      {!canEdit && <p className="rounded-field bg-paper px-4 py-3">{s.readOnly}</p>}
      <FormField label={s.doubleValidation} hint={s.doubleValidationHint} required>
        {(field) => (
          <Input
            {...field}
            value={doubleValidation}
            onChange={(e) => setDoubleValidation(e.target.value)}
            inputMode="numeric"
            disabled={!canEdit}
          />
        )}
      </FormField>
      <FormField label={s.dailyCap} hint={s.dailyCapHint} required>
        {(field) => (
          <Input
            {...field}
            value={dailyCap}
            onChange={(e) => setDailyCap(e.target.value)}
            inputMode="numeric"
            disabled={!canEdit}
          />
        )}
      </FormField>
      <FormField label={s.gapAlert} hint={s.gapAlertHint} required>
        {(field) => (
          <Input
            {...field}
            value={gapAlert}
            onChange={(e) => setGapAlert(e.target.value)}
            inputMode="numeric"
            disabled={!canEdit}
          />
        )}
      </FormField>
      <Outcome result={result} next={pageOf(eventId, "reglages")} />
      {canEdit && (
        <Button type="submit" loading={pending} className="self-start">
          {s.submit}
        </Button>
      )}
    </form>
  );
}
