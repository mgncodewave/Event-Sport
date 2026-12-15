import Link from "next/link";
import { CalendarClock, MapPin, Receipt, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { sec_registration } from "@/messages/sections/registration";
import { sec_payments } from "@/messages/sections/payments";
import { ManualPaymentPanel } from "@/features/payments/manual-panel";
import type { ManualPaymentView, PaymentMethodView } from "@/features/payments/manual";
import { PaymentPanel } from "@/features/payments/payment-panel";
import type { PaymentView } from "@/features/payments/types";
import { abandonRegistration } from "./actions";
import { FileForm } from "./file-form";
import { HoldTimer } from "./hold-timer";
import { isEditable, referenceOf, secondsLeft } from "./status";
import type { RegistrationFile } from "./types";

const messages = { registration: sec_registration, payments: sec_payments } as const;

const t = messages.registration;

export interface FileViewData {
  file: RegistrationFile;
  rules: { version: number; body: string; createdAt: string } | null;
  health: string;
  cashHoldHours: number;
  now: Date;
  /** The latest Mobile Money payment of the file, if any (S08 resumes where the participant left off). */
  payment: PaymentView | null;
  /** The mock provider's sandbox panel: offered outside production only. */
  sandbox: boolean;
  /** The number of the receipt once the file is paid: the way back to it stays on the page. */
  receiptNumber: number | null;
  /**
   * Manual transfer (E2, D-124): when the organizer published a number, the participant pays by transfer and declares
   * it; otherwise the aggregator flow of P07 stays (mock until a contract is signed).
   */
  manual?: { methods: PaymentMethodView[]; payment: ManualPaymentView | null; receivedFcfa: number };
}

/** What is said about the person, the category and the amount (the amount is the database's, never the browser's). */
export function Recap({ file }: { file: RegistrationFile }) {
  const first = file.event.firstSessionAt ? new Date(file.event.firstSessionAt) : null;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="h-sub">{t.file.recap}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="text-muted">{t.file.participant}</dt>
        <dd className="font-medium break-words">
          {file.participant.firstName} {file.participant.lastName}
        </dd>
        <dt className="text-muted">{t.file.category}</dt>
        <dd className="font-medium break-words">{file.category.label}</dd>
        <dt className="text-muted">{t.file.amount}</dt>
        <dd className="font-bold">
          {file.amountFcfa === 0 ? messages.registration.start.free : formatFcfa(file.amountFcfa)}
        </dd>
        <dt className="text-muted">{t.file.reference}</dt>
        <dd className="font-mono font-medium tracking-wide">{referenceOf(file.id)}</dd>
      </dl>
      <ul className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm text-muted">
        {first && (
          <li className="flex items-center gap-2">
            <CalendarClock aria-hidden className="size-4 shrink-0" />
            {formatDayTime(first)}
          </li>
        )}
        {file.event.venue && (
          <li className="flex items-center gap-2">
            <MapPin aria-hidden className="size-4 shrink-0" />
            <span className="break-words">{file.event.venue}</span>
          </li>
        )}
      </ul>
      {file.duplicateSuspected && <p className="text-sm text-warning">{t.list.duplicate}</p>}
    </Card>
  );
}

/** The body of the page for the file's real state: form while nothing is held, hold while one is, summary after. */
export function FileBody({ data }: { data: FileViewData }) {
  const { file, rules, now } = data;
  const status = file.effectiveStatus;

  if (isEditable(status)) {
    const acceptedBefore = file.rulesAcceptedAt !== null;
    return (
      <div className="flex flex-col gap-(--space-stack)">
        {status === "expired" && (
          <Card className="flex flex-col gap-1 border-warning/40 bg-warning-bg">
            <h2 className="h-sub">{t.expired.title}</h2>
            <p>{t.expired.body}</p>
          </Card>
        )}
        <Card className="flex flex-col gap-4">
          <FileForm
            registrationId={file.id}
            categoryId={file.category.id}
            isMinor={file.participant.isMinor}
            resuming={status === "expired"}
            cashHoldHours={data.cashHoldHours}
            rules={rules ? { version: rules.version, body: rules.body } : null}
            startHref={`/evenements/${file.event.slug}/inscription`}
            initial={{
              consentParticipation: file.consentParticipationAt !== null,
              consentImage: file.consentImageAt !== null,
              consentHealth: file.consentHealthAt !== null,
              healthInfo: data.health,
            }}
            rulesChanged={
              acceptedBefore && rules !== null && new Date(rules.createdAt) > new Date(file.rulesAcceptedAt as string)
            }
          />
          {file.status === "draft" && (
            <form action={abandonRegistration} className="border-t border-line pt-3">
              <input type="hidden" name="registrationId" value={file.id} />
              <Button type="submit" variant="ghost" size="sm">
                {t.file.abandon}
              </Button>
            </form>
          )}
        </Card>
      </div>
    );
  }

  if (status === "pending_payment") {
    return (
      <Card className="flex flex-col gap-4">
        <h2 className="h-sub">{t.hold.onlineTitle}</h2>
        <HoldTimer initialSeconds={secondsLeft(file.reservedUntil, now)} />
        <p className="flex items-center gap-2 font-medium">
          <Ticket aria-hidden className="size-5 text-forest" />
          {t.hold.amountDue} : {formatFcfa(file.amountFcfa)}
        </p>
        <div className="border-t border-line pt-4">
          {data.manual && data.manual.methods.length > 0 ? (
            <ManualPaymentPanel
              registrationId={file.id}
              amountFcfa={file.amountFcfa}
              methods={data.manual.methods}
              payment={data.manual.payment}
              receivedFcfa={data.manual.receivedFcfa}
            />
          ) : (
            <PaymentPanel
              registrationId={file.id}
              amountFcfa={file.amountFcfa}
              initial={data.payment}
              sandbox={data.sandbox}
            />
          )}
        </div>
      </Card>
    );
  }

  if (status === "reserved_cash") {
    const until = file.reservedUntil ? formatDayTime(new Date(file.reservedUntil)) : "";
    return (
      <Card className="flex flex-col gap-3">
        <h2 className="h-sub">{t.hold.cashTitle}</h2>
        <p>{t.hold.cashLead(until)}</p>
        <p className="font-bold">
          {t.hold.amountDue} : {formatFcfa(file.amountFcfa)}
        </p>
      </Card>
    );
  }

  const done = t.done[status as keyof typeof t.done];
  return (
    <Card className="flex flex-col gap-3">
      <p>{done}</p>
      <div className="flex flex-wrap gap-3">
        {data.receiptNumber !== null && (
          <Button asChild variant="secondary" size="sm">
            <Link href={`/inscriptions/${file.id}/recu`}>
              <Receipt aria-hidden className="size-4" />
              {messages.payments.confirmed.receipt}
            </Link>
          </Button>
        )}
        <Button asChild variant="secondary" size="sm">
          <Link href={`/evenements/${file.event.slug}`}>{t.file.openEvent}</Link>
        </Button>
      </div>
    </Card>
  );
}
