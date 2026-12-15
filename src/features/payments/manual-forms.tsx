"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, RadioGroup } from "@/components/ui/choice";
import { FormField, Input, Textarea } from "@/components/ui/form-field";
import { formatFcfa } from "@/lib/money";
import { sec_payments } from "@/messages/sections/payments";
import { FormDialog, Outcome } from "./finance-forms";
import type { FinanceResult } from "./finance-schemas";
import { savePaymentMethod, verifyManualPayment, voidReceipt } from "./manual-actions";
import type { Operator } from "./manual";

const messages = { payments: sec_payments } as const;

const t = messages.payments.manualStaff;

type Decision = "confirm" | "reject" | "needs_info";

/** The organizer's decision on one declared transfer (E2). */
export function VerifyManualDialog({
  eventId,
  paymentId,
  participant,
  expectedFcfa,
  next,
}: {
  eventId: string;
  paymentId: string;
  participant: string;
  expectedFcfa: number;
  next: string;
}) {
  const [decision, setDecision] = useState<Decision>("confirm");
  const [received, setReceived] = useState(String(expectedFcfa));
  const [accept, setAccept] = useState(false);
  const [note, setNote] = useState("");
  const amount = Number(received);
  const different = decision === "confirm" && Number.isInteger(amount) && amount > 0 && amount !== expectedFcfa;
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={t.decideFor(participant)}>
          {t.decide}
        </Button>
      }
      title={t.dialogTitle}
      description={t.dialogLead}
      submitLabel={t.submit}
      cancelLabel={t.cancel}
      danger={decision === "reject"}
      next={next}
      submit={() =>
        verifyManualPayment({
          eventId,
          paymentId,
          decision,
          received: decision === "confirm" ? received : undefined,
          note,
          acceptDifference: different && accept,
        })
      }
    >
      <p className="rounded-field border border-warning/40 bg-warning-bg p-3 text-sm font-medium">{t.warning}</p>
      <RadioGroup
        legend={t.decision}
        value={decision}
        onValueChange={(value) => setDecision(value as Decision)}
        options={[
          { value: "confirm", label: t.confirm },
          { value: "reject", label: t.reject },
          { value: "needs_info", label: t.needsInfo },
        ]}
      />
      {decision === "confirm" ? (
        <>
          <FormField label={t.received} hint={t.receivedHint(formatFcfa(expectedFcfa))} required>
            {(field) => (
              <Input
                {...field}
                inputMode="numeric"
                value={received}
                onChange={(event) => setReceived(event.target.value.replace(/\D/g, ""))}
                maxLength={8}
              />
            )}
          </FormField>
          {different && (
            <Checkbox
              label={t.difference}
              description={t.differenceHint}
              checked={accept}
              onCheckedChange={(value) => setAccept(value === true)}
            />
          )}
        </>
      ) : (
        <FormField label={decision === "reject" ? t.note : t.noteInfo} required>
          {(field) => (
            <Textarea
              {...field}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={3}
            />
          )}
        </FormField>
      )}
    </FormDialog>
  );
}

/** One operator's number for an event, as participants will see it. */
export function PaymentMethodForm({
  eventId,
  operator,
  initial,
}: {
  eventId: string;
  operator: Operator;
  initial: { phone: string; beneficiary: string; instructions: string; active: boolean } | null;
}) {
  const label = messages.payments.panel[operator];
  const m = t.methods;
  const [phone, setPhone] = useState(initial?.phone.replace(/^\+241/, "") ?? "");
  const [beneficiary, setBeneficiary] = useState(initial?.beneficiary ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [result, setResult] = useState<FinanceResult | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setResult(null);
    startTransition(async () => {
      setResult(await savePaymentMethod({ eventId, operator, phone, beneficiary, instructions, active }));
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-field border border-line p-4" noValidate>
      <h3 className="font-bold">{label}</h3>
      <FormField label={m.phone} hint={m.phoneHint} required>
        {(field) => (
          <Input
            {...field}
            type="tel"
            inputMode="numeric"
            maxLength={14}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        )}
      </FormField>
      <FormField label={m.beneficiary} required>
        {(field) => (
          <Input
            {...field}
            value={beneficiary}
            onChange={(event) => setBeneficiary(event.target.value)}
            maxLength={80}
          />
        )}
      </FormField>
      <FormField label={m.instructions}>
        {(field) => (
          <Textarea
            {...field}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            maxLength={600}
            rows={2}
          />
        )}
      </FormField>
      <Checkbox label={m.active} checked={active} onCheckedChange={(value) => setActive(value === true)} />
      <Outcome result={result} next={`/staff/evenements/${eventId}/paiements?vue=reglages`} />
      <Button type="submit" variant="secondary" loading={pending} className="self-start">
        {m.save(label)}
      </Button>
    </form>
  );
}

/** Voiding a receipt (Finance): it stays, marked voided, with the reason. */
export function VoidReceiptDialog({
  eventId,
  receiptId,
  label,
}: {
  eventId: string;
  receiptId: string;
  label: string;
}) {
  const [reason, setReason] = useState("");
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="ghost" aria-label={t.voidReceiptFor(label)}>
          {t.voidReceipt}
        </Button>
      }
      title={t.voidTitle}
      description={t.voidLead}
      submitLabel={t.voidSubmit}
      cancelLabel={t.cancel}
      danger
      next={`/recus/${receiptId}`}
      submit={() => voidReceipt({ eventId, receiptId, reason })}
    >
      <FormField label={t.voidReason} required>
        {(field) => (
          <Textarea
            {...field}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            rows={3}
          />
        )}
      </FormField>
    </FormDialog>
  );
}
