import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { messages } from "@/messages/fr";

const t = messages.payments.receipt;

export interface ReceiptData {
  number: number;
  event_name: string;
  amount_fcfa: number;
  issued_at: string;
  mode: "mobile_money" | "cash" | "free";
  unique_reference: string;
  participant_label: string;
  category_label: string;
  desk_code: string;
}

/**
 * A receipt, on screen and on paper: black on white, no background, one column. The number is the event's own
 * continuous numbering (no gap, no repeat), so that a book of receipts can be checked against the system (doc 09 §8.3).
 */
export function ReceiptSheet({ receipt, verifyUrl }: { receipt: ReceiptData; verifyUrl?: string }) {
  const lines: [string, string][] = [
    [t.event, receipt.event_name],
    [t.participant, receipt.participant_label],
    [t.category, receipt.category_label],
    [t.amount, formatFcfa(receipt.amount_fcfa)],
    [t.date, formatDayTime(new Date(receipt.issued_at))],
    [t.modeLabel, t.mode[receipt.mode]],
  ];
  const codes: [string, string][] = [
    [t.reference, receipt.unique_reference],
    [t.deskCode, receipt.desk_code],
    ...(verifyUrl ? ([["Vérifier ce reçu", verifyUrl]] as [string, string][]) : []),
  ];
  return (
    <article
      aria-labelledby="receipt-title"
      className="theme-day flex max-w-xl flex-col gap-4 rounded-field border border-line bg-surface p-6 print:border-0 print:p-0"
    >
      <h2 id="receipt-title" className="text-2xl font-extrabold text-ink tabular-nums">
        {t.number(receipt.number)}
      </h2>
      <dl className="grid grid-cols-1 gap-y-0.5 sm:grid-cols-[auto_1fr] sm:gap-x-6 sm:gap-y-2">
        {lines.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-sm text-muted sm:text-base">{label}</dt>
            <dd className="mb-2 font-medium sm:mb-0">{value}</dd>
          </div>
        ))}
        {codes.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-sm text-muted sm:text-base">{label}</dt>
            <dd className="mb-2 font-mono text-sm font-medium break-all sm:mb-0">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{t.note}</p>
    </article>
  );
}
